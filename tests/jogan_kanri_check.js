// 上限管理の一覧：パターン表示・在籍のみ・テスト事業所を出さない・送信しない
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const K = require(path.join(root, 'leo_jg_kanri.js'));
const sql = fs.readFileSync(path.join(root, 'supabase/leo_jg_kanri.sql'), 'utf8');
const js = fs.readFileSync(path.join(root, 'leo_jg_kanri.js'), 'utf8');
const cfg = fs.readFileSync(path.join(root, 'config.js'), 'utf8');
const idx = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const uke = fs.readFileSync(path.join(root, 'leo_jogan_uke.js'), 'utf8');
const jogan = fs.readFileSync(path.join(root, 'leo_jogan.js'), 'utf8');

assert.strictEqual(K.formatOffice('unknown', 'さくら', '2450200957'), '要確認');
assert.strictEqual(K.formatOffice('none', 'レオ', '2450201047'), '—');
assert.strictEqual(K.formatOffice('A', 'レオ', '2450201047'), 'レオ（2450201047）');
assert.strictEqual(K.formatOffice('B', 'さくら四日市', '2450200957'), 'さくら四日市（2450200957）');
assert.strictEqual(K.yenCap(4600, false), '4,600円');
assert.strictEqual(K.yenCap(0, true), '無償化');

const kids = [
  { name: '山根 一輝', jukyusha_no: '0000025965', cap_monthly: 4600, mushouka: false },
  { name: '平山 悠翔', jukyusha_no: '0000032078', cap_monthly: 4600, mushouka: false },
  { name: '加藤 湊', jukyusha_no: '0000027292', cap_monthly: 0, mushouka: true },
  { name: '新しい子', jukyusha_no: '0000099999', cap_monthly: 4600, mushouka: false },
  { name: '大森 愛子', jukyusha_no: '0000032359', cap_monthly: 0, mushouka: false }
];
const infos = [
  { name: '山根 一輝', left_on: null, sort_order: 8 },
  { name: '平山 悠翔', left_on: null, sort_order: 15 },
  { name: '加藤 湊', left_on: null, sort_order: 7 },
  { name: '新しい子', left_on: null, sort_order: 20 },
  { name: '大森 愛子', left_on: '2026-03-31', sort_order: 1 }
];
const kanri = [
  { child: '山根 一輝', pattern: 'A', kanri_office_name: 'レオ', kanri_office_no: '2450201047', other_offices: 'ここから未来へ四日市校（2450201161）', sort_no: 1, active: true },
  { child: '平山 悠翔', pattern: 'B', kanri_office_name: 'さくら四日市', kanri_office_no: '2450200957', other_offices: 'さくら四日市（2450200957）', sort_no: 7, active: true },
  { child: '加藤 湊', pattern: 'none', kanri_office_name: null, kanri_office_no: null, other_offices: null, sort_no: 10, active: true }
];
const months = [
  { child: '平山 悠翔', result_kind: 2, status: '結果票受領（管理結果【2】）' }
];
const ukeData = {
  offices: [
    { id: 2, name: 'ここから未来へ四日市校', is_test: false },
    { id: 1, name: 'テスト事業所', is_test: true }
  ],
  ocs: [
    { id: 5, office_id: 2, child: '山根 一輝', active: true },
    { id: 1, office_id: 1, child: '山根 一輝', active: true }
  ],
  subs: [{ office_id: 2, version: 1, leo_jg_sub_row: [{ oc_id: 5, child: '山根 一輝', total_yen: 60999 }] }],
  flags: [],
  results: []
};
const rows = K.buildRows(kids, infos, kanri, months, ukeData);
assert.ok(!rows.some(r => r.name === '大森 愛子'), '退所は出さない');
assert.deepStrictEqual(rows.map(r => r.name), ['新しい子', '山根 一輝', '平山 悠翔', '加藤 湊']);
assert.strictEqual(rows[0].pattern, 'unknown');
assert.ok(rows[0].statusText.includes('一覧にまだ行がありません') || rows[0].note.includes('一覧にまだ行がありません'));
assert.ok(rows[1].statusText.includes('ここから未来へ四日市校：総費用到着'));
assert.ok(!rows[1].statusText.includes('テスト事業所'), 'テスト用事業所は出さない');
assert.ok(rows[2].statusText.includes('結果票受領'));
assert.strictEqual(rows[3].meta.group, '管理なし');

assert.ok(sql.includes('create table if not exists public.leo_jg_kanri'));
assert.ok(sql.includes('create policy leo_jg_kanri_all'));
assert.ok(sql.includes("pattern in ('A', 'B', 'none', 'unknown')"));
assert.ok(sql.includes("on conflict (child) do nothing"));
assert.ok(cfg.includes("#leo/jogan_list") && cfg.includes("'上限管理', '#leo/jogan_list'") && !cfg.includes('上限管理の一覧') && !cfg.includes("'上限額管理', '#leo/jogan'") && !cfg.includes("'上限管理 受付所'"));
assert.ok(idx.includes('leo_jg_kanri.js') && idx.includes("sub === 'jogan_list'"));
const steps = fs.readFileSync(path.join(root, 'leo_jogan_steps.js'), 'utf8');
assert.ok(uke.includes('LEO_JG_STEPS') && steps.includes('#leo/jogan_list') && jogan.includes('#leo/jogan_list'));
for (const s of [js, sql]) {
  assert.ok(!/soumu@/.test(s), 'soumu@ は使わない');
  assert.ok(!/斉藤|齋藤/.test(s));
  assert.ok(!/notify_enqueue|sendmail|gmail\.com\/mail/.test(s), '送信しない');
}
console.log('jogan_kanri ok');
