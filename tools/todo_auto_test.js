// 「私への依頼」の自動済（todo_auto.js）：終わりの証拠があるときだけ済にし、読めない・足りないときは何もしない
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'todo_auto.js'), 'utf8');
const NOW = '2026-12-02';
function load(db, extra) {
  const calls = [];
  const sb = async (p, opt) => {
    calls.push({ p, opt });
    if (opt && opt.method === 'PATCH') { const id = +/id=eq\.(\d+)/.exec(p)[1]; const t = (db.todos || []).find(x => x.id === id); if (t && !/neq\.done/.test(p) || t && t.status !== 'done') Object.assign(t, JSON.parse(opt.body)); return null; }
    for (const [re, fn] of db.routes || []) if (re.test(p)) { const r = fn(p); if (r instanceof Error) throw r; return r; }
    throw new Error('no route ' + p);
  };
  const sandbox = Object.assign({ sb, console, DEMO: false, today: () => NOW, setTimeout: () => 0, esc: s => String(s), alert() {}, location: { hash: '' },
    canManage: () => true, myUid: () => 'me', jdMatchLink: (links, c) => links.find(l => l.child.replace(/\s/g, '') === c.replace(/\s/g, '')) },
    extra || {});
  vm.createContext(sandbox); vm.runInContext(src + '\nthis.TAx = { taKind, taEval, taAuto, taUndo, taNoteText, taAutoCapable, taBannerHtml, taNote, TA, taBantoOpened };', sandbox);
  return { T: sandbox.TAx, calls, sandbox };
}
const R = (re, v) => [re, typeof v === 'function' ? v : () => v];
(async () => {
  // 種類の判定
  const { T } = load({ routes: [] });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(T.taKind('leo:close:2026-11:kakunin'))), { kind: 'kakunin', ym: '2026-11' });
  assert.strictEqual(T.taKind('leo:close:2026-11:nikki').kind, 'close_nikki');
  assert.strictEqual(T.taKind('leo:close:2026-11:jippi').kind, 'close_jippi');
  assert.strictEqual(T.taKind('leo:close:2026-11:handoff').kind, 'close_handoff');
  assert.strictEqual(T.taKind('leo:kakunin:2026-10').kind, 'kakunin');
  assert.strictEqual(T.taKind('leo:plan:増田匠杜').name, '増田匠杜');
  assert.strictEqual(T.taKind('leo:cert:児童Aさん:valid_to').field, 'valid_to');
  assert.strictEqual(T.taKind('leo:hiyari:open').kind, 'hiyari');
  assert.strictEqual(T.taKind('ht:T01:S0001').staff, 'S0001');
  assert.strictEqual(T.taKind('esign:labor_contract:3').id, '3');
  assert.strictEqual(T.taKind('banto:msg:7').kind, 'banto_msg');
  assert.strictEqual(T.taKind('banto:guide:v1:abc'), null);   // 案内は番頭さんの画面を開いたとき（taBantoOpened）
  assert.strictEqual(T.taKind('freeway:staff-info:x'), null); // 手動のまま
  assert.strictEqual(T.taKind('kin:visit-blank:x:2026-11-28'), null);
  assert.strictEqual(T.taKind(null), null);
  assert.ok(T.taAutoCapable('taxcal:1') && T.taAutoCapable('dakoku:req:3') && !T.taAutoCapable('banto:guide:v1:x'));

  // 実績確認
  const kk = (links, confs, js, ns) => ({ routes: [R(/leo_confirm_links/, links), R(/leo_confirmations/, confs), R(/leo_jisseki/, js), R(/leo_nikki/, ns)] });
  const L3 = [{ token: 'a', child: '児童 A', line_sent_at: '2026-12-02T01:00:00Z' }, { token: 'b', child: '児童B', line_sent_at: null }, { token: 'c', child: '児童C', line_sent_at: '2026-12-02T02:00:00Z' }];
  const todo = (key, o) => Object.assign({ id: 1, source_key: key, status: 'open', title: 't', note: '終わったら「済」を押してください。', assignee: 'me', created_at: '2026-11-10T00:00:00Z' }, o || {});
  let m = load(kk(L3, [], [{ child: '児童A' }, { child: '児童B' }], [{ child: '児童C' }]));
  assert.strictEqual(await m.T.taEval(todo('leo:close:2026-11:kakunin')), null, '1人まだ');
  m = load(kk(L3, [{ token: 'b' }], [{ child: '児童A' }, { child: '児童B' }], [{ child: '児童C' }]));
  assert.ok(/11月分の実績確認が3家庭ぜんぶ/.test(await m.T.taEval(todo('leo:close:2026-11:kakunin'))), '3家庭とも送った/確認済み');
  m = load(kk(L3, [{ token: 'b' }], [{ child: '児童A' }, { child: '児童D' }], []));
  assert.strictEqual(await m.T.taEval(todo('leo:close:2026-11:kakunin')), null, '実績のある子にリンクがない');
  m = load(kk([], [], [{ child: '児童A' }], []));
  assert.strictEqual(await m.T.taEval(todo('leo:close:2026-11:kakunin')), null, 'リンクなし');
  m = load(kk(L3, [{ token: 'b' }], [], []), { canManage: () => false });
  assert.strictEqual(await m.T.taEval(todo('leo:close:2026-11:kakunin')), null, '管理者以外は判定しない');
  m = load({ routes: [R(/leo_confirm_links/, new Error('403'))] });
  assert.strictEqual(await m.T.taEval(todo('leo:close:2026-11:kakunin')), null, '読めないときは何もしない');

  // 実費・上限管理
  const bill = { lunch: 600, snack: 100, burden: 0, adjust_yen: 0 };
  m = load({ routes: [R(/leo_jippi/, [{ ...bill, sent: true }, { ...bill, sent: false, paid_at: '2026-12-01' }, { lunch: 0, snack: 0, burden: 0, adjust_yen: 0, sent: false }])] });
  assert.ok(/実費請求が2人ぜんぶ/.test(await m.T.taEval(todo('leo:close:2026-11:jippi'))));
  m = load({ routes: [R(/leo_jippi/, [{ ...bill, sent: true }, { ...bill, sent: false }])] });
  assert.strictEqual(await m.T.taEval(todo('leo:close:2026-11:jippi')), null);
  m = load({ routes: [R(/leo_jippi/, [])] });
  assert.strictEqual(await m.T.taEval(todo('leo:close:2026-11:jippi')), null);
  // 上限管理：工程が全員「済み」のときだけ（管理なしの子は数えない）。工程が読めないときは何もしない
  const STP = items => ({ LEO_JG_STEPS: { monthItems: async () => items } });
  m = load({ routes: [] }, STP([{ steps: [1], done: true }, { steps: [1], done: true }, { skip: '不要', done: null }]));
  assert.ok(/上限管理が対象の2人ぜんぶ済み/.test(await m.T.taEval(todo('leo:close:2026-11:handoff'))));
  m = load({ routes: [] }, STP([{ steps: [1], done: true }, { steps: [1], done: false }]));
  assert.strictEqual(await m.T.taEval(todo('leo:close:2026-11:handoff')), null);
  m = load({ routes: [] }, STP([{ skip: '不要', done: null }]));
  assert.strictEqual(await m.T.taEval(todo('leo:close:2026-11:handoff')), null);
  m = load({ routes: [] });
  assert.strictEqual(await m.T.taEval(todo('leo:close:2026-11:handoff')), null);

  // 月末チェック
  const pack = { events: [1], nikki: [1], jisseki: [1] };
  const chk = (fix, rows, p) => ({ leoLoadCheckPack: async () => p || pack, leoBuildMonthCheck: () => ({ fix, rows: rows || [] }) });
  m = load({ routes: [] }, chk(0));
  assert.ok(/11月の月末チェックが要修正0件/.test(await m.T.taEval(todo('leo:close:2026-11:nikki'))));
  m = load({ routes: [] }, chk(2));
  assert.strictEqual(await m.T.taEval(todo('leo:close:2026-11:nikki')), null);
  m = load({ routes: [] }, chk(0, [{ kind: 'no_record' }]));
  assert.strictEqual(await m.T.taEval(todo('leo:close:2026-11:nikki')), null, '日誌も実績もない予定があれば済にしない');
  m = load({ routes: [] }, chk(0, [], { events: [], nikki: [], jisseki: [] }));
  assert.strictEqual(await m.T.taEval(todo('leo:close:2026-11:nikki')), null, '読めていない（空）ときは済にしない');
  m = load({ routes: [] }, { ...chk(0), today: () => '2026-11-30' });
  assert.strictEqual(await m.T.taEval(todo('leo:close:2026-11:nikki')), null, '月の途中は済にしない');

  // 個別支援計画
  const plan = st => ({ planData: async () => ({ rows: [{ '児童名': '増田 匠杜' }] }), loadLeftIndex: async () => ({}),
    planChildStatus: () => Object.assign({ gone: false, leavingBeforeNext: false, st: 3 }, st) });
  for (const [st, ok] of [[{ st: 7 }, /本案の同意まで済み/], [{ gone: true }, /退所しました/], [{ leavingBeforeNext: true }, /次の計画が始まる前/], [{ st: 3 }, null]]) {
    m = load({ routes: [] }, plan(st));
    const r = await m.T.taEval(todo('leo:plan:増田匠杜'));
    ok ? assert.ok(ok.test(r), JSON.stringify(st)) : assert.strictEqual(r, null);
  }
  m = load({ routes: [] }, plan({ st: 7 })); assert.strictEqual(await m.T.taEval(todo('leo:plan:知らない子')), null, '名簿にない子は何もしない');

  // 受給者証
  const cert = (end, left) => ({ leoCertRows: async () => [{ name: '児童 A', contract_end: end, valid_to: end, cap_to: null }], loadLeftIndex: async () => ({}), leftDone: () => !!left,
    leoDaySpan: (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5), leoCertMd: iso => +iso.slice(5, 7) + '/' + +iso.slice(8, 10) });
  m = load({ routes: [] }, cert('2027-03-31'));
  assert.ok(/終わりの日が 3\/31 に直りました/.test(await m.T.taEval(todo('leo:cert:児童A:contract_end'))));
  m = load({ routes: [] }, cert('2026-12-05')); assert.strictEqual(await m.T.taEval(todo('leo:cert:児童A:contract_end')), null, '7日以内のまま');
  m = load({ routes: [] }, cert('2026-12-05', true)); assert.ok(/退所/.test(await m.T.taEval(todo('leo:cert:児童A:contract_end'))));
  m = load({ routes: [] }, cert('')); assert.strictEqual(await m.T.taEval(todo('leo:cert:児童A:contract_end')), null, '日付が空は何もしない');
  m = load({ routes: [] }, cert('2027-03-31')); assert.strictEqual(await m.T.taEval(todo('leo:cert:別の子:contract_end')), null);

  // ヒヤリハット・直しの衝突（本人宛て＋管理者のときだけ）
  m = load({ routes: [R(/hiyari\?/, []), R(/leo_edits/, [])] });
  assert.ok(/未確認が0件/.test(await m.T.taEval(todo('leo:hiyari:open'))));
  assert.ok(/日誌の直しが0件/.test(await m.T.taEval(todo('leo:edits:衝突'))));
  assert.strictEqual(await m.T.taEval(todo('leo:hiyari:open', { assignee: 'other' })), null, '他の人宛てを会長が開いても、見えない0件で済にしない');
  m = load({ routes: [R(/hiyari\?/, [{ id: 1 }]), R(/leo_edits/, [{ id: 2 }])] });
  assert.strictEqual(await m.T.taEval(todo('leo:hiyari:open')), null);
  assert.strictEqual(await m.T.taEval(todo('leo:edits:衝突')), null);

  // 研修・署名・番頭さん
  m = load({ routes: [R(/ht_records/, p => { assert.ok(p.includes('training_id=eq.T01') && p.includes('staff_id=eq.S0001') && p.includes('taken_at=gte.')); return [{ id: 9 }]; })] });
  assert.ok(/合格/.test(await m.T.taEval(todo('ht:T01:S0001'))));
  m = load({ routes: [R(/ht_records/, [])] }); assert.strictEqual(await m.T.taEval(todo('ht:T01:S0001')), null);
  m = load({ routes: [R(/staff_docs/, [{ status: 'signed' }])] }); assert.ok(/署名/.test(await m.T.taEval(todo('esign:labor_contract:3'))));
  m = load({ routes: [R(/staff_docs/, [{ status: 'issued' }])] }); assert.strictEqual(await m.T.taEval(todo('esign:labor_contract:3')), null);
  m = load({ routes: [R(/banto_msg/, [{ staff_seen: true }])] }); assert.ok(/読みました/.test(await m.T.taEval(todo('banto:msg:7'))));
  m = load({ routes: [R(/banto_msg/, [])] }); assert.strictEqual(await m.T.taEval(todo('banto:chair:7')), null);

  // taAuto：済にして note を残す／戻した依頼・手動の依頼・DEMO は触らない／エラーでも一覧は壊さない
  const mk = () => [todo('leo:close:2026-11:kakunin', { id: 1 }), todo('leo:close:2026-11:nikki', { id: 2, note: '【手動に戻した】' }), todo(null, { id: 3, title: '手動の依頼' }), todo('freeway:staff-info:x', { id: 4 })];
  const db = { todos: mk(), routes: kk(L3, [{ token: 'b' }], [{ child: '児童A' }], []).routes };
  m = load(db, chk(0));
  const res = await m.T.taAuto(db.todos);
  assert.strictEqual(JSON.stringify(res.done.map(d => d.x.id)), '[1]');
  assert.strictEqual(JSON.stringify(res.open.map(x => x.id)), '[2,3,4]');
  const patch = m.calls.find(c => c.opt && c.opt.method === 'PATCH'); const body = JSON.parse(patch.opt.body);
  assert.strictEqual(m.calls.filter(c => c.opt && c.opt.method === 'PATCH').length, 1);
  assert.ok(body.status === 'done' && /^終わったら「済」を押してください。／自動で済（\d+\/\d+ \d\d:\d\d）：11月分の実績確認が3家庭ぜんぶ/.test(body.note), body.note);
  assert.ok(/自動で済になりました|自動で「済」にしました/.test(m.T.taBannerHtml(res.done)) && m.T.taBannerHtml(res.done).includes('taUndo(1)'));
  assert.ok(m.T.taNoteText(todo('leo:close:2026-11:kakunin')).includes('自動で「済」になります'));
  assert.strictEqual(m.T.taNoteText(todo('freeway:staff-info:x')), '終わったら「済」を押してください。');
  m = load({ todos: mk(), routes: [R(/leo_confirm_links/, new Error('500'))] }, chk(0));
  const r2 = await m.T.taAuto(mk()); assert.strictEqual(r2.done.length, 0); assert.strictEqual(r2.open.length, 4);
  m = load(db, Object.assign(chk(0), { DEMO: true }));
  const r3 = await m.T.taAuto(mk()); assert.strictEqual(r3.done.length, 0); assert.strictEqual(m.calls.length, 0);
  // 二回目の note に自動の印を重ねない
  assert.strictEqual((m.T.taNote({ note: 'a／自動で済（12/1 09:00）：古い理由' }, '新しい').match(/自動で済/g) || []).length, 1);
  // もどす：open に戻し、手動に戻した印をつける
  const d2 = { todos: [todo('leo:close:2026-11:kakunin', { id: 5, status: 'done', note: 'メモ／自動で済（12/2 09:00）：理由' })], routes: [R(/staff_todo\?id=eq\.5&select=note/, [{ note: 'メモ／自動で済（12/2 09:00）：理由' }])] };
  m = load(d2); await m.T.taUndo(5);
  assert.strictEqual(d2.todos[0].status, 'open'); assert.strictEqual(d2.todos[0].note, 'メモ／【手動に戻した】');
  assert.strictEqual(await m.T.taEval(d2.todos[0]), null, '戻した依頼は二度と自動で済にしない');
  // 番頭さんの案内：画面を開いたら済
  const d3 = { todos: [{ id: 8, note: null, status: 'open' }], routes: [R(/source_key=like/, [{ id: 8, note: null }])] };
  m = load(d3); await m.T.taBantoOpened(); assert.strictEqual(d3.todos[0].status, 'done'); assert.ok(/番頭さんの画面を開きました/.test(d3.todos[0].note));

  // 組み込み：画面側が自動済を呼ぶ・既存の7日ルールと他の自動済は残る
  const rep = fs.readFileSync(path.join(root, 'report.js'), 'utf8'), idx = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok((rep.match(/taAuto\(/g) || []).length >= 5 && rep.includes('srSurveyWaitFilter(au.open)') && rep.includes('SR_WAIT_DAYS = 7'));
  assert.ok(fs.readFileSync(path.join(root, 'chair.js'), 'utf8').includes('taAuto(todos0)'));
  assert.ok(fs.readFileSync(path.join(root, 'banto.js'), 'utf8').includes('taBantoOpened'));
  assert.ok(idx.includes('todo_auto.js?v=') && idx.indexOf('todo_auto.js') < idx.indexOf('report.js'));
  assert.ok(rep.includes('自動で済になります') && rep.includes('終わったら <a href="#report">私への依頼</a> で'));
  console.log('todo_auto_test ok');
})().catch(e => { console.error(e); process.exit(1); });
