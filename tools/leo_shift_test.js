// 実態のシフト（leo_shift.js）の計算テスト：型＋その日だけの変更のマージ、休みの除外、11/27 安藤休み
const assert = require('assert');
const S = require('../leo_shift.js');
const A = 'ando', K = 'kato', Y = 'yokota', F = 'fumi';
const data = {
  staff: [{ user_id: A, name: '安藤　尚子' }, { user_id: K, name: '加藤　幸弘' }, { user_id: Y, name: '横田　祥' }, { user_id: F, name: '中村　文' }],
  base: [
    { user_id: A, dow: 1, start: '10:30', end: '14:30' }, { user_id: A, dow: 5, start: '10:30', end: '14:30' },
    { user_id: K, dow: 5, start: '15:00', end: '17:00' },
    { user_id: Y, dow: 1, start: '10:00', end: '12:00' },
    { user_id: F, dow: 1, start: '14:00', end: '17:00' }, { user_id: F, dow: 2, start: '15:30', end: '17:00' },
    { user_id: F, dow: 4, start: '14:30', end: '17:00' }, { user_id: F, dow: 5, start: '14:00', end: '17:00' }],
  days: [
    { id: 1, day: '2026-11-27', user_id: A, kind: '休み', note: '安藤先生休み' },
    { id: 2, day: '2026-11-24', user_id: F, kind: '時間変更', start: '16:00', end: '17:30' },
    { id: 3, day: '2026-11-25', user_id: K, kind: '追加', start: '11:00', end: '13:00', note: '代わり' }],
};
// 曜日・週
assert.strictEqual(S.shiftDow('2026-11-27'), 5);
assert.strictEqual(S.shiftMonday('2026-11-27'), '2026-11-23');
assert.strictEqual(S.shiftMonday('2026-11-23'), '2026-11-23');
assert.strictEqual(S.shiftMonday('2026-11-29'), '2026-11-23');
// 型
let c = S.shiftCell(data, '2026-11-20', A);
assert.strictEqual(c.state, 'base'); assert.deepStrictEqual(c.slots, [{ start: '10:30', end: '14:30' }]);
// 27日 安藤は休み（型はあるが消える）
c = S.shiftCell(data, '2026-11-27', A);
assert.strictEqual(c.state, 'off'); assert.strictEqual(c.slots.length, 0); assert.strictEqual(c.note, '安藤先生休み'); assert.strictEqual(c.base.length, 1);
// 時間変更
c = S.shiftCell(data, '2026-11-24', F);
assert.strictEqual(c.state, 'change'); assert.deepStrictEqual(c.slots, [{ start: '16:00', end: '17:30' }]);
// 型のない日の追加
c = S.shiftCell(data, '2026-11-25', K);
assert.strictEqual(c.state, 'add'); assert.strictEqual(c.slots[0].start, '11:00');
// 入らない日
assert.strictEqual(S.shiftCell(data, '2026-11-25', A).state, 'none');
// 27日に入る人：安藤は外れ、加藤・文が入る
assert.deepStrictEqual(S.shiftOnDuty(data, '2026-11-27').sort(), ['中村　文', '加藤　幸弘'].sort());
assert.deepStrictEqual(S.shiftOnDuty(data, '2026-11-20').sort(), ['中村　文', '加藤　幸弘', '安藤　尚子'].sort());
// 時刻つき（前後30分まで）
assert.deepStrictEqual(S.shiftOnDuty(data, '2026-11-23', '10:15').sort(), ['安藤　尚子', '横田　祥'].sort());
assert.deepStrictEqual(S.shiftOnDuty(data, '2026-11-23', '17:20'), ['中村　文']);
assert.deepStrictEqual(S.shiftOnDuty(data, '2026-11-23', '18:00'), []);
// 候補：常勤（表にいない）は残る、休みは外れる、シフト外は別枠
const names = ['齊藤連', '中村　友香', '安藤　尚子', '加藤　幸弘', '横田　祥', '中村　文', '保護者'];
let k = S.shiftCandidates(names, data, '2026-11-27', '16:00');
assert.ok(k.main.includes('齊藤連') && k.main.includes('中村　友香') && k.main.includes('保護者'));
assert.ok(k.main.includes('加藤　幸弘') && k.main.includes('中村　文'));
assert.deepStrictEqual(k.off, ['安藤　尚子']);
assert.deepStrictEqual(k.other, ['横田　祥']);
// 選択肢：休みの安藤は出ない。ただし保存済みなら残して選んだまま（書き換えない）
let h = S.shiftOptionsHtml(names, data, '2026-11-27', '16:00', '');
assert.ok(!h.includes('安藤'));
assert.ok(h.includes('<optgroup label="シフト外"><option value="横田　祥">'));
h = S.shiftOptionsHtml(names, data, '2026-11-27', '16:00', '安藤 尚子');
assert.ok(h.includes('<option value="安藤 尚子" selected>'));
h = S.shiftOptionsHtml(names, data, '2026-11-27', '16:00', '知らない人');
assert.ok(h.includes('<option value="知らない人" selected>'));
// シフトが読めないときは従来どおり全員
assert.deepStrictEqual(S.shiftCandidates(names, null, '2026-11-27').main, names);
// カレンダー用：27日は 安藤＝不在（休み）、文・加藤＝勤務。古い Google の勤務行（同じ人）はシフトを優先して隠す
const ev = S.shiftEvents(data, '2026-11-27', '2026-11-27');
assert.ok(ev.some(e => e.kind === '不在' && e.staff === '安藤　尚子' && /休み（安藤先生休み）/.test(e.title)));
assert.ok(ev.some(e => e.kind === '勤務' && e.staff === '中村　文' && e.title === '14:00〜17:00'));
assert.ok(ev.every(e => !e.id));
const old = [{ id: 9, day: '2026-11-27', kind: '勤務', staff: '中村 文', title: 'あや先生 14:00' }, { id: 10, day: '2026-11-27', kind: '勤務', staff: '齊藤　連', title: '' }, { id: 11, day: '2026-11-27', kind: '利用', child: 'x' }];
const merged = S.shiftMergeEvents(old, data, '2026-11-27', '2026-11-27');
assert.ok(!merged.some(e => e.id === 9));
assert.ok(merged.some(e => e.id === 10) && merged.some(e => e.id === 11));
assert.strictEqual(S.shiftMergeEvents(old, null, '2026-11-27', '2026-11-27'), old);
// 打刻との照らし合わせ（管理者用）
const d2 = { ...data, punches: [{ user_id: A, day: '2026-11-20', in: '10:27', out: '14:30' }, { user_id: F, day: '2026-11-20', in: '14:25', out: '17:00' }, { user_id: A, day: '2026-11-24', in: '10:27', out: '15:33' }] };
const gaps = S.shiftPunchGaps(d2, ['2026-11-20', '2026-11-24', '2026-11-27'], '2026-11-26');
assert.ok(gaps.some(g => /11\/20.*中村 文.*14:25/.test(g)));
assert.ok(!gaps.some(g => /11\/20.*安藤/.test(g)));
assert.ok(gaps.some(g => /11\/24.*安藤.*予定はありません/.test(g)));
assert.ok(gaps.some(g => /11\/20.*加藤.*出勤の打刻がありません/.test(g)));
assert.ok(!gaps.some(g => /11\/27/.test(g)));
assert.deepStrictEqual(S.shiftPunchGaps(data, ['2026-11-20'], '2026-11-26'), []);

// 型の「いつから」（note の from:YYYY-MM-DD。それより前の日は出さない。空欄は前からずっと）
const dataFrom = {
  staff: [{ user_id: Y, name: '横田　祥' }, { user_id: A, name: '安藤　尚子' }],
  base: [
    { user_id: Y, dow: 3, start: '10:30', end: '13:30', note: 'from:2026-11-18' },
    { user_id: A, dow: 3, start: '10:30', end: '14:30' },
    { user_id: A, dow: 3, start: '15:00', end: '16:00', note: 'from:2026-11-18 午後から' }],
  days: []
};
c = S.shiftCell(dataFrom, '2026-11-11', Y);
assert.strictEqual(c.state, 'none'); assert.strictEqual(c.slots.length, 0);
c = S.shiftCell(dataFrom, '2026-11-18', Y);
assert.strictEqual(c.state, 'base'); assert.deepStrictEqual(c.slots, [{ start: '10:30', end: '13:30' }]);
c = S.shiftCell(dataFrom, '2026-11-11', A);
assert.strictEqual(c.state, 'base'); assert.deepStrictEqual(c.slots, [{ start: '10:30', end: '14:30' }]);
c = S.shiftCell(dataFrom, '2026-11-18', A);
// 「いつから」の型はその日から前の型と入れ替わる（前の日は前の型のまま）
assert.strictEqual(c.state, 'base'); assert.deepStrictEqual(c.slots, [{ start: '15:00', end: '16:00' }]);
assert.ok(!S.shiftEvents(dataFrom, '2026-11-11', '2026-11-11').some(e => e.staff === '横田　祥'));
assert.ok(S.shiftEvents(dataFrom, '2026-11-18', '2026-11-18').some(e => e.kind === '勤務' && e.staff === '横田　祥' && e.title === '10:30〜13:30'));
const kn = S.shiftCandidates(['横田　祥', '安藤　尚子', '齊藤連'], dataFrom, '2026-11-11', '11:00');
assert.deepStrictEqual(kn.other, ['横田　祥']);
assert.ok(kn.main.includes('安藤　尚子') && kn.main.includes('齊藤連'));
const kn2 = S.shiftCandidates(['横田　祥', '安藤　尚子'], dataFrom, '2026-11-18', '11:00');
assert.ok(kn2.main.includes('横田　祥') && !kn2.main.includes('安藤　尚子'));
// メモの読み書き（いつから＋残すメモ）。保存し直しても日付とメモが残る
assert.strictEqual(S.shiftSlotFrom('from:2026-11-18'), '2026-11-18');
assert.strictEqual(S.shiftSlotRest('from:2026-11-18'), '');
assert.strictEqual(S.shiftSlotFrom('from:2026-11-18 午後から'), '2026-11-18');
assert.strictEqual(S.shiftSlotRest('from:2026-11-18 午後から'), '午後から');
assert.strictEqual(S.shiftSlotFrom('午後から'), '');
assert.strictEqual(S.shiftSlotRest('午後から'), '午後から');
assert.strictEqual(S.shiftSlotFrom(''), '');
assert.strictEqual(S.shiftPackNote('2026-11-18', '午後から'), 'from:2026-11-18 午後から');
assert.strictEqual(S.shiftPackNote('2026-11-18', ''), 'from:2026-11-18');
assert.strictEqual(S.shiftPackNote('', '午後から'), '午後から');
assert.strictEqual(S.shiftPackNote('', ''), '');
assert.strictEqual(S.shiftPackNote(S.shiftSlotFrom('from:2026-11-18 午後から'), S.shiftSlotRest('from:2026-11-18 午後から')), 'from:2026-11-18 午後から');
const slotH = S.shiftBaseSlotHtml(3, { start: '10:30', end: '13:30', note: 'from:2026-11-18 午後から' });
assert.ok(slotH.includes('いつから') && slotH.includes('type="date"') && slotH.includes('value="2026-11-18"'));
assert.ok(slotH.includes('value="10:30"') && slotH.includes('value="13:30"') && slotH.includes('value="午後から"'));
const blankH = S.shiftBaseSlotHtml(3, { start: '10:30', end: '13:30', note: '' });
assert.ok(blankH.includes('class="sh-bf" value=""'));
const newH = S.shiftBaseSlotHtml(3, { start: '', end: '', note: S.shiftPackNote(S.shiftMonday('2026-11-18'), '') });
assert.ok(newH.includes('value="2026-11-16"'));

// 休所の日は、いつもの型を出さない（祝日と同じ。その日だけの行は消さない）
const closedData = { ...data, closed: ['2026-12-30', '2026-12-31', '2027-01-01'] };
assert.strictEqual(S.shiftCell(data, '2026-12-31', F).state, 'base', '休所を渡さないときは型どおり');
c = S.shiftCell(closedData, '2026-12-31', F);
assert.strictEqual(c.state, 'hol');
assert.strictEqual(c.closed, true);
assert.strictEqual(c.slots.length, 0);
assert.ok(!S.shiftEvents(closedData, '2026-12-31', '2026-12-31').some(e => e.kind === '勤務'), '休所の日はカレンダーに勤務を足さない');
assert.strictEqual(S.shiftCell(closedData, '2027-01-01', K).state, 'hol');
assert.strictEqual(S.shiftCell(closedData, '2026-12-30', Y).state, 'hol', '型の無い人でも休所の日は休所');
const closedAdd = { ...closedData, days: data.days.concat([{ id: 9, day: '2026-12-31', user_id: F, kind: '追加', start: '10:00', end: '12:00' }]) };
assert.ok(S.shiftCell(closedAdd, '2026-12-31', F).slots.length, '休所でもその日だけの追加は出す');

// その日だけの「休み」は、新しいJSを読まなくても型を消す（ゆか先生 12/30 さち・12/31 あや）
const offData = { ...data, days: data.days.concat([
  { id: 10, day: '2026-12-30', user_id: Y, kind: '休み', note: '年末年始のお休み' },
  { id: 11, day: '2026-12-31', user_id: F, kind: '休み', note: '年末年始のお休み' },
]) };
assert.strictEqual(S.shiftCell(offData, '2026-12-30', Y).state, 'off');
assert.strictEqual(S.shiftCell(offData, '2026-12-31', F).state, 'off');
assert.ok(!S.shiftEvents(offData, '2026-12-30', '2026-12-31').some(e => e.kind === '勤務'), '休みの日は勤務を出さない');
const offClosed = { ...offData, closed: ['2026-12-30', '2026-12-31'] };
assert.ok(!S.shiftEvents(offClosed, '2026-12-30', '2026-12-31').length, '休所の日はカレンダーに勤務も不在も出さない');

(async () => {
  const D = require('../leo_driver.js');
  global.leoListedStaff = D.leoListedStaff;
  global.leoPickerNames = D.leoPickerNames;
  global.leoSortStaffNames = D.leoSortStaffNames;
  global.leoSortStaffRows = D.leoSortStaffRows;
  global.sb = async () => ({
    can_edit: true,
    staff: [{ user_id: 'k', name: '河合　尚美' }, { user_id: 'a', name: '安藤　尚子' }],
    pick: [{ user_id: 'k', name: '河合尚美' }, { user_id: 's', name: '齊藤　連' }, { user_id: 'm', name: '宮本　幸子' }],
    base: [{ user_id: 'k', dow: 1, start: '10:00', end: '12:00' }, { user_id: 'a', dow: 1, start: '10:30', end: '14:30' }],
    days: [{ id: 9, day: '2026-11-16', user_id: 'k', kind: '休み', note: '' }],
    punches: [{ user_id: 'k', day: '2026-11-16', in: '10:00', out: '12:00' }, { user_id: 'a', day: '2026-11-16', in: '10:30', out: '14:30' }],
  });
  S.shiftClear();
  const loaded = await S.shiftLoad('2026-11-16', '2026-11-22');
  assert.ok(loaded.staff.some(s => s.name.includes('安藤')) && !loaded.staff.some(s => s.name.includes('河合')));
  assert.ok(loaded.pick.some(p => p.name.includes('齊藤')) && loaded.pick.some(p => p.name.includes('宮本')));
  assert.deepStrictEqual(loaded.pick.map(p => p.name), ['齊藤　連', '宮本　幸子']);
  assert.ok(!loaded.pick.some(p => p.name.includes('河合')));
  assert.ok(!loaded.base.some(b => b.user_id === 'k') && loaded.base.some(b => b.user_id === 'a'));
  assert.ok(!loaded.days.some(d => d.user_id === 'k'));
  assert.ok(!loaded.punches.some(p => p.user_id === 'k') && loaded.punches.some(p => p.user_id === 'a'));
  const ev = S.shiftEvents(loaded, '2026-11-16', '2026-11-16');
  assert.ok(!ev.some(e => String(e.staff).includes('河合')));
  assert.ok(ev.some(e => String(e.staff).includes('安藤')));
  const opts = S.shiftOptionsHtml(['河合　尚美', '安藤　尚子', '齊藤連'], loaded, '2026-11-16', '11:00', '');
  assert.ok(!opts.includes('河合') && opts.includes('安藤'));
  const kept = S.shiftOptionsHtml(['安藤　尚子'], loaded, '2026-11-16', '11:00', '河合 尚美');
  assert.ok(kept.includes('value="河合 尚美"') && kept.includes('selected'));
  delete global.sb;
  console.log('leo_shift_test: ok');
})().catch(e => { console.error(e); process.exit(1); });
