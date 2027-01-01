// node tools/dairi_juryo_test.js — 法定代理受領通知のロジック・SQL・事業所番号動的取得チェック
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Lib = require('../dairi_juryo_lib.js');

// 1. 和暦・発行日バリデーション（提供月の翌月20日は必ず弾く）
assert.strictEqual(Lib.toReiwaYm('2026-11'), '令和8年11月分');
assert.strictEqual(Lib.toReiwaDate('2027-01-15'), '令和9年1月15日');
assert.strictEqual(Lib.minIssueDate('2026-11'), '2027-01-01');
assert.strictEqual(Lib.validateIssueDate('2026-11', '2026-12-20', '').ok, false, '提供月の翌月20日は入金前のため不可');
assert.strictEqual(Lib.validateIssueDate('2026-11', '2027-01-10', '2027-01-15').ok, false, '国保連支払日より前は不可');
assert.strictEqual(Lib.validateIssueDate('2026-11', '2027-01-15', '2027-01-15').ok, true, '支払日当日はOK');
assert.strictEqual(Lib.validateIssueDate('2026-11', '2027-01-20', '2027-01-15').ok, true, '支払日以降はOK');

// 2. 金額バリデーション・返戻/保留の除外
assert.strictEqual(Lib.canIssueNotice({ status: 'ok', total_yen: 50000, benefit_yen: 45400, burden_yen: 4600 }), true);
assert.strictEqual(Lib.canIssueNotice({ status: 'ok', total_yen: 50000, benefit_yen: 45000, burden_yen: 4600 }), false, '内訳不一致は不可');
assert.strictEqual(Lib.canIssueNotice({ status: 'ok', total_yen: 50000, benefit_yen: null, burden_yen: 0 }), false, '空欄は推測で埋めない');
assert.strictEqual(Lib.canIssueNotice({ status: 'henrei', total_yen: 50000, benefit_yen: 45400, burden_yen: 4600 }), false, '返戻は通知対象外');
assert.strictEqual(Lib.canIssueNotice({ status: 'horyu', total_yen: 50000, benefit_yen: 45400, burden_yen: 4600 }), false, '保留は通知対象外');

// 3. 通知書文面（3事業所）
const seed = Lib.demoSeed();
const leo = seed.offices.find(o => o.office_key === 'leo');
const chamu = seed.offices.find(o => o.office_key === 'chamu');
const kin = seed.offices.find(o => o.office_key === 'kintoun');

const nLeo = Lib.buildNoticeData(leo, '2026-11', seed.items[0], '2027-01-15');
assert.strictEqual(nLeo.title, '法定代理受領通知書');
assert.strictEqual(nLeo.recipientLine, '見本 花子 様');
assert.ok(nLeo.body.includes('児童福祉法に基づき、貴殿が受領すべき障害児通所給付費について'));
assert.ok(nLeo.note.includes('追加の請求が発生することはございません'));

const nChamu = Lib.buildNoticeData(chamu, '2026-11', { target_name: '見本 茶夢', recipient_name: '見本 茶夢', total_yen: 80000, benefit_yen: 80000, burden_yen: 0 }, '2027-01-15');
assert.ok(nChamu.body.includes('障害者総合支援法に基づき、貴殿が受領すべき介護給付費について'), '茶夢（生活介護）は介護給付費');

const nKin = Lib.buildNoticeData(kin, '2026-11', { target_name: '見本 金斗', recipient_name: '見本 金斗', total_yen: 60000, benefit_yen: 60000, burden_yen: 0 }, '2027-01-15');
assert.ok(nKin.body.includes('障害者総合支援法に基づき、貴殿が受領すべき介護給付費について'));
assert.strictEqual(nKin.officeNo, '0000000003');

// 4. 承認ハッシュ（1円でも変われば再承認必須）
const h1 = Lib.computeApprovalHash(seed.batch, seed.items);
const batchOk = Object.assign({}, seed.batch, { approved_at: '2027-01-15T01:00:00Z', approved_snapshot_hash: h1 });
assert.strictEqual(Lib.isApprovalValid(batchOk, seed.items), true);
const edited = seed.items.map((x, i) => i === 0 ? Object.assign({}, x, { total_yen: x.total_yen + 1 }) : x);
assert.strictEqual(Lib.isApprovalValid(batchOk, edited), false, '金額変更で承認が自動無効化される');

// 5. 国保連PDFテキスト解析＆照合
const samplePdf = [
  '障害児通所給付費明細書（確認リスト） 事業所番号 0000000001',
  '1000000001 見本 太郎 総費用額 54,200 給付費請求額 49,600 利用者負担額 4,600',
  '1000000003 見本 三郎 返戻 PU43 受給者証確認',
].join('\n');
const parsed = Lib.parseKokuhoPdfText(samplePdf, '0000000001');
assert.strictEqual(parsed.rows.length, 2);
assert.strictEqual(parsed.rows[0].total_yen, 54200);
assert.strictEqual(parsed.rows[0].benefit_yen, 49600);
assert.strictEqual(parsed.rows[0].burden_yen, 4600);
assert.strictEqual(parsed.rows[1].status, 'henrei');
const rec = Lib.reconcilePdfRows(seed.items, parsed.rows);
assert.strictEqual(rec.matched, 2);
assert.strictEqual(rec.unmatchedPdf.length, 0);

// 6. SQLとUIコードの安全性チェック（金斗雲・茶夢の事業所番号を直書きしていないこと、承認はis_chair()のみ）
const sql = fs.readFileSync(path.join(__dirname, '../supabase/dairi_juryo.sql'), 'utf8');
assert.ok(sql.includes('kin_office_setting'), '金斗雲の事業所番号は kin_office_setting から動的取得');
assert.ok(sql.includes('chamu_billing_settings'), '茶夢の事業所番号は chamu_billing_settings から動的取得');
assert.ok(!sql.includes('2412220408'), '誤った事業所番号 2412220408 を含まない');
assert.ok(!sql.includes('2412220465'), '金斗雲の事業所番号をSQLに直書きしない');
assert.ok(sql.includes('if not public.is_chair() then'), '承認は is_chair() のみ');
const ui = fs.readFileSync(path.join(__dirname, '../dairi_juryo.js'), 'utf8');
assert.ok(!ui.includes('2412220408') && !ui.includes('2412220465'), 'UIに金斗雲の事業所番号を直書きしない');

console.log('ALL dairi_juryo_test CHECKS PASSED');
