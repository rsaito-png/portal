// 上限管理 受付所：計算・公開ページの守り（名前・全桁・soumu を置かない、1割の入力欄なし、送信しない）
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const J = require(path.join(root, 'jogan_uke_lib.js'));
const html = fs.readFileSync(path.join(root, 'jogan_uke.html'), 'utf8');
const staff = fs.readFileSync(path.join(root, 'leo_jogan_uke.js'), 'utf8');
const sql = fs.readFileSync(path.join(root, 'supabase/leo_jogan_uke.sql'), 'utf8');
// 10月分の結果票と同じ（レオ62,108／他60,481、上限4,600 → 結果1）
let c = J.calc({ cap: 4600, leo: { total: 62108 }, others: [{ office_id: 1, office_no: '2450201237', name: 'X', total: 60481 }] });
assert.strictEqual(c.kind, 1); assert.deepStrictEqual(c.lines.map(l => l.after), [4600, 0]);
c = J.calc({ cap: 4600, leo: { total: 20000 }, others: [{ office_id: 1, name: 'A', total: 30000 }, { office_id: 2, name: 'B', total: 10000 }] });
assert.strictEqual(c.kind, 3); assert.deepStrictEqual(c.lines.map(l => l.after), [2000, 2600, 0]);
c = J.calc({ cap: 4600, leo: { total: 10000 }, others: [{ office_id: 1, name: 'A', total: 10000 }] });
assert.strictEqual(c.kind, 2);
c = J.calc({ cap: 4600, mushouka: true, leo: { total: 90000 }, others: [{ office_id: 1, name: 'A', total: 90000 }] });
assert.deepStrictEqual(c.lines.map(l => l.after), [0, 0]);
assert.strictEqual(J.ichiwari(34312), 3431); assert.strictEqual(J.ichiwari(10297), 1029); assert.strictEqual(J.ichiwari(10297, true), 0);
assert.deepStrictEqual(J.warnings(10000, 10000), ['same']); assert.deepStrictEqual(J.warnings(1000000, null), ['digit']);
const g = J.guide({ ym: '2026-11', officeName: 'A', email: 'a@example.com', url: 'U', deadline: '2026-12-03', expiresAt: '2026-12-31T15:00:00Z' });
assert.ok(g.body.includes('齊藤 連') && g.body.includes('rsaito@psr-seishinkai.org') && g.body.includes('12月3日'));
for (const s of [html, staff, sql, fs.readFileSync(path.join(root, 'jogan_uke_lib.js'), 'utf8')]) {
  assert.ok(!/soumu@/.test(s), 'soumu@ は使わない');
  assert.ok(!/斉藤|齋藤/.test(s));
  assert.ok(!/notify_enqueue|sendmail|gmail\.com\/mail/.test(s), '送信しない');
}
assert.ok(!/1割の負担額（円）|ichiwari_yen/.test(html), '先方の画面に1割の欄はない');
assert.ok(html.includes("leo_jg_open") && !html.includes('/rest/v1/leo_jg_'), '匿名はRPCだけ');
assert.ok(sql.includes('revoke all on public.leo_jg_office'));
console.log('jogan_uke ok');
// 共生型＋処遇改善Ⅲ（平山くんの例：所定1,076＋処遇改善Ⅲ153＝1,229単位＝12,732円になる日数の形）
{ const d = [];
  for (let i = 0; i < 2; i++) d.push({ day: `2026-11-1${i}`, status: '出席', start: '14:30', end: '17:00', pick: true, drop: true });
  const c = J.leoCostKyosei({ kind: '放デイ' }, d); // 430*2+54*4=1076
  assert.strictEqual(c.sub, 1076); assert.strictEqual(c.shogu, 153); assert.strictEqual(c.units, 1229); assert.strictEqual(c.cost, 12732); }
console.log('kyosei ok');
// 伏字：氏名は RPC（leo_jg_mask）で作り、公開ページは masked だけを使う
{ const m = fs.readFileSync(path.join(root, 'supabase/leo_jogan_uke_mask.sql'), 'utf8');
  assert.ok(m.includes("'masked', public.leo_jg_mask(oc.child)") && html.includes('r.masked') && !/\.child\b/.test(html)); }
console.log('mask ok');
// 結果票も先方には伏字（決まった項目だけ詰め直す）
{ const m = fs.readFileSync(path.join(root, 'supabase/leo_jogan_uke_mask.sql'), 'utf8');
  assert.ok(m.includes("'guardian', public.leo_jg_mask(") && m.includes("'jukyusha_no', '…' || right(") && !m.includes("'sheet', x.sheet)")); }
console.log('mask sheet ok');
// 代理入力（メール受領）
{ const m = fs.readFileSync(path.join(root, 'supabase/leo_jogan_uke_proxy.sql'), 'utf8'), j = fs.readFileSync(path.join(root, 'leo_jogan_uke.js'), 'utf8');
  assert.ok(m.includes("'leo_proxy_mail'") && m.includes('revoke all on function public.leo_jg_proxy_submit') && j.includes("rpcSb('leo_jg_proxy_submit'") && j.includes('レオが代理入力（メール受領）')); }
console.log('proxy ok');
// 事業所番号2つ・見込みの版
{ const m = fs.readFileSync(path.join(root, 'supabase/leo_jogan_uke_alt_prov.sql'), 'utf8');
  assert.ok(m.includes('office_no_alt') && m.includes('y.provisional') && m.includes("'masked', public.leo_jg_mask(")); }
console.log('alt/prov ok');
// 保護者確認の表示（レオ側だけ）
{ const j = fs.readFileSync(path.join(root, 'leo_jogan_uke.js'), 'utf8'), h = fs.readFileSync(path.join(root, 'jogan_uke.html'), 'utf8');
  assert.ok(j.includes('leo_confirm_links?month=eq.') && j.includes('相違あり（直し待ち）') && j.includes('実績を直さないまま確定しますか') && !h.includes('leo_confirm')); }
console.log('kakunin ok');
// 電話番号の下4桁で開く／備考（総合窓口）／「当事業所の利用者ではありません」
{ const h = fs.readFileSync(path.join(root, 'jogan_uke.html'), 'utf8'), q = fs.readFileSync(path.join(root, 'supabase', 'leo_jogan_uke_tel.sql'), 'utf8'), j = fs.readFileSync(path.join(root, 'leo_jogan_uke.js'), 'utf8');
  assert.ok(h.includes("rpc('leo_jg_gate'") && h.includes('事業所の電話番号の下4桁') && !h.includes('わからない') && !h.includes('開けないときは'));
  assert.ok(h.includes('当事業所の利用者ではありません') && !h.includes('>番号が違う<') && h.includes('id="remarks"') && h.includes('p_remarks'));
  assert.ok(q.includes('leo_jg_tel4') && q.includes("'remarks', s.remarks") && q.includes('／備考：') && !/'tel',\s*o\.tel/.test(q));
  assert.ok(j.includes('je_tel') && j.includes("meta('remarks'")); }
console.log('tel/remarks ok');
