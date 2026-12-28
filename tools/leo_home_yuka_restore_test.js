// 中村友香だけ 2026-12-28 までのレオホーム。ほかの職員は4フォルダのまま。
// node tools/leo_home_yuka_restore_test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const cfg = fs.readFileSync(path.join(root, 'config.js'), 'utf8');
const cfgWin = {};
vm.runInNewContext(cfg, { window: cfgWin });
const leo = cfgWin.PORTAL_CONFIG.offices.find(o => o.id === 'leo');
const chamu = cfgWin.PORTAL_CONFIG.offices.find(o => o.id === 'chamu');
const homeSrc = html.slice(html.indexOf('const hideFromHome'), html.indexOf('async function leoHomeStatus'));

function render(role, duty, name, office) {
  const sbx = {
    DUTY: duty, ROLE: role, IS_CHAIR: false,
    MY_FULL_NAME: String(name || '').replace(/[\s　]/g, ''),
    canManage: () => role === '事務' || duty === '管理者' || duty === '児発管',
    canLeoHomeTodo: () => role === '事務' || duty === '管理者' || duty === '児発管' || String(name || '').replace(/[\s　]/g, '') === '中村友香',
    office: office || leo,
  };
  vm.runInNewContext(homeSrc + '\nthis.head = officeHeadHtml(office); this.body = office && office.home ? leoHomeBody(office) : ""; this.direct = isLeoDirectStaff();', sbx);
  return sbx;
}

assert.ok(html.includes("const LEO_DIRECT_STAFF = ['中村友香']"), '対象は中村友香だけ');
assert.ok(html.includes('function leoHomeBodyLegacy'), '以前のタイル画面を残す');
assert.ok(html.includes('日次（毎日）') && html.includes('leo-folder'), '4フォルダの画面も残す');

const yuka = render('職員', '児発管', '中村友香');
assert.strictEqual(yuka.direct, true);
assert.ok(yuka.head.includes('class="leo-head-row"') && yuka.head.includes('class="pl-punch"'), '中村友香は見出し横に打刻');
assert.ok(yuka.head.includes('id="leo_todo_btn"') && yuka.head.includes('📣 あなたへの') && yuka.head.includes('>お知らせ<'), '打刻の右横にあなたへのお知らせ');
assert.ok(yuka.head.includes('id="home_todo"') && yuka.head.includes('leo-head-todo-panel'), 'お知らせ一覧は見出しの下');
assert.ok(yuka.body.includes('毎日やる') && yuka.body.includes('class="grid leo3 leo6"'), '横に並ぶタイル（leo6）');
assert.ok(!yuka.body.includes('leo-folder') && !yuka.body.includes('日次（毎日）'), '中村友香に4フォルダは出さない');
['#leo/kids', '#leo/sougei', '#leo/hiyari', '#leo/line', '#leo/nikki', '#leo/shift', '#leo/g1'].forEach(h => {
  assert.ok(yuka.body.includes('href="' + h + '"'), '中村友香のホームに ' + h);
});
assert.ok(yuka.body.includes('中村友香担当'), '担当欄を出す');
assert.ok(yuka.body.includes('href="#leo/master"') && yuka.body.includes('href="#leo/check"') && yuka.body.includes('href="#leo/jippi"'), '担当欄に型表・月末チェック・実費');
assert.ok(!yuka.body.includes('id="home_todo"'), '本文側にお知らせ枠を置かない');
assert.ok(yuka.body.includes('id="leo_home_cal"'), 'カレンダーは残す');

const yukaSpace = render('職員', '児発管', '中村 友香');
assert.ok(yukaSpace.body.includes('毎日やる') && !yukaSpace.body.includes('leo-folder'), 'スペース入り氏名も以前の画面');

const otherField = render('職員', '現場支援員', '中村文');
assert.strictEqual(otherField.direct, false);
assert.ok(!otherField.head.includes('pl-punch') && !otherField.head.includes('leo_todo_btn'), 'ほかの職員の見出しに打刻・お知らせボタンを置かない');
assert.ok(otherField.body.includes('leo-folder') && otherField.body.includes('日次（毎日）') && otherField.body.includes('月次（毎月）'), 'ほかの職員は4フォルダ');
assert.ok(otherField.body.includes('計画（半年ごと）') && otherField.body.includes('新規・変更時'), '4フォルダの見出し');
assert.ok(!otherField.body.includes('毎日やる') && !otherField.body.includes('中村友香担当') && !otherField.body.includes('leo6'), 'ほかの職員に以前のタイル画面を出さない');
assert.ok(!otherField.body.includes('id="home_todo"'), 'ほかの職員のレオホームにお知らせ枠を置かない');

const otherKanri = render('職員', '児発管', '齊藤連');
assert.ok(otherKanri.body.includes('leo-folder') && otherKanri.body.includes('日次（毎日）'), '児発管でも本人以外は4フォルダ');
assert.ok(otherKanri.body.includes('leo-folder-cnt">5') && otherKanri.body.includes('leo-folder-cnt">8') && otherKanri.body.includes('leo-folder-cnt">3') && otherKanri.body.includes('leo-folder-cnt">6'), '児発管のフォルダ件数は今のホームと同じ');
assert.ok(!otherKanri.body.includes('毎日やる') && !otherKanri.head.includes('pl-punch'), '児発管でも本人以外はフォルダのまま');

const clerk = render('事務', '現場支援員', '宮本幸子');
assert.ok(clerk.body.includes('leo-folder') && !clerk.body.includes('毎日やる'), '事務も4フォルダのまま');

const chamuHead = render('職員', '現場支援員', '中村友香', chamu);
assert.ok(!chamuHead.head.includes('pl-punch') && !chamuHead.head.includes('leo-folder') && chamuHead.head.includes('茶夢'), '茶夢の見出しは変えない');

assert.ok(html.includes('あなたへのお知らせは総合トップページだけに出し、事業所ページには出さない'), 'ほかの職員向けの現行コメントは残す');
assert.ok(html.includes('id="home_offices"') && html.includes('障害福祉事業'), '総合トップの事業所一覧は残す');

console.log('leo_home_yuka_restore_test ok');
