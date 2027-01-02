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
assert.ok(yuka.head.includes('class="leo-head-row leo-head-top4"') && yuka.head.includes('class="leo-head-tools"') && yuka.head.includes('class="leo-top4"'), '中村友香は見出しの右に4ボタン');
assert.ok(yuka.head.includes('>レオ<') && !yuka.head.includes('児発・放デイ'), '中村友香の見出しはレオだけ。（児発・放デイ）は出さない');
assert.ok(yuka.head.indexOf('leo-head-left') < yuka.head.indexOf('leo-head-tools') && yuka.head.indexOf('leo-head-tools') < yuka.head.indexOf('leo-top4'), '4ボタンは見出しの右の道具枠');
assert.ok(yuka.head.includes('href="#sknews"') && yuka.head.includes('星心会<br>ニュース') && yuka.head.includes('📰'), '星心会ニュースと新聞アイコン');
assert.ok(yuka.head.includes('href="#hitokoto"') && yuka.head.includes('会長から<br>ひとこと') && yuka.head.includes('👑'), '会長からひとことと王冠アイコン');
assert.ok(yuka.head.includes('href="#dakoku"') && yuka.head.includes('出退勤') && yuka.head.includes('⏰') && yuka.head.includes('出勤・退勤する') && yuka.head.includes('id="pl_clock"'), '出退勤は打刻画面へ。時計アイコンと出勤・退勤するを残す');
assert.ok(yuka.head.includes('id="leo_todo_btn"') && yuka.head.includes('私への依頼') && yuka.head.includes('📣'), '私への依頼とメガホンアイコン');
assert.ok(yuka.head.indexOf('星心会<br>ニュース') < yuka.head.indexOf('会長から<br>ひとこと') && yuka.head.indexOf('会長から<br>ひとこと') < yuka.head.indexOf('data-top4="出退勤"') && yuka.head.indexOf('data-top4="出退勤"') < yuka.head.indexOf('私への依頼'), '4ボタンは左から指定の順');
assert.ok(yuka.head.includes('id="home_todo"') && yuka.head.includes('leo-head-todo-panel'), '依頼一覧はボタンを押すと見出しの下に開く');
assert.ok(!yuka.head.includes('class="pl-punch"') && !yuka.head.includes('あなたへの'), '以前の打刻カードとあなたへのお知らせボタンは置かない');
assert.ok(yuka.body.includes('毎日やる') && yuka.body.includes('class="grid leo3 leo6"'), '横に並ぶタイル（leo6）');
assert.ok(yuka.body.includes('leo-folder') && yuka.body.includes('日次（毎日）') && yuka.body.includes('月次（毎月）') && yuka.body.includes('計画（半年ごと）') && yuka.body.includes('新規・変更時'), '中村友香の担当欄の下に4フォルダ');
['#leo/kids', '#leo/sougei', '#leo/hiyari', '#leo/line', '#leo/nikki', '#leo/shift', '#leo/g1'].forEach(h => {
  assert.ok(yuka.body.includes('href="' + h + '"'), '中村友香のホームに ' + h);
});
assert.ok(yuka.body.includes('中村友香担当'), '担当欄を出す');
assert.ok(yuka.body.includes('href="#leo/master"') && yuka.body.includes('href="#leo/check"') && yuka.body.includes('href="#leo/jippi"'), '担当欄に型表・月末チェック・実費');
assert.ok(!yuka.body.includes('id="home_todo"'), '本文側にお知らせ枠を置かない');
assert.ok(yuka.body.includes('id="leo_home_cal"'), 'カレンダーは残す');
{
  const whoAt = yuka.body.indexOf('中村友香担当');
  const folderAt = yuka.body.indexOf('日次（毎日）');
  const dailyAt = yuka.body.indexOf('毎日やる');
  const jimuAt = yuka.body.indexOf('>事務<');
  assert.ok(dailyAt >= 0 && jimuAt > dailyAt && whoAt > jimuAt && folderAt > whoAt, '並びは毎日やる→事務→中村友香担当→4フォルダ');
  const before = yuka.body.slice(0, folderAt);
  ['毎日やる', '今日の利用児童', '送迎', 'ヒヤリハット', 'LINE報告を書く', '日誌', '事務', 'シフト', '事務・計画', '中村友香担当', '来月の利用予定', '送迎<br>型表', '緊急連絡', '個別支援計画<br>（管理）', 'モニタリング<br>シート', '受給者証の入力（保護者から）', '月末チェック', 'サービス提供<br>実績記録', '利用料実費請求', '送迎用<br>職員の顔写真'].forEach(label => {
    assert.ok(before.includes(label), 'フォルダより前に残す: ' + label);
  });
  const who = before.slice(whoAt);
  const rows = [...who.matchAll(/<div class="grid leo3 leo6">([\s\S]*?)<\/div>/g)].map(m => m[1]);
  assert.strictEqual(rows.length, 2, '中村友香担当は2行のまま');
  assert.strictEqual((rows[0].match(/href="#leo\/[^"]+"/g) || []).join('|'), 'href="#leo/yotei"|href="#leo/mealcount"|href="#leo/aya"|href="#leo/master"|href="#leo/sougei_staff"|href="#leo/jukyusha"', '1行目は利用予定・食事人数・あや先生・型表・顔写真・受給者証');
  assert.strictEqual((rows[1].match(/href="#leo\/[^"]+"/g) || []).join('|'), 'href="#leo/check"|href="#leo/jidobetsu"|href="#leo/jippi"|href="#leo/plan"|href="#leo/monitoring"|href="#leo/kinkyu"', '2行目は月末チェックから緊急連絡まで');
  assert.ok(yuka.body.includes('leo-folder-cnt">5') && yuka.body.includes('leo-folder-cnt">8') && yuka.body.includes('leo-folder-cnt">3') && yuka.body.includes('leo-folder-cnt">6'), '児発管のフォルダ件数はほかの職員と同じ');
  assert.ok(yuka.body.includes('href="#leo/jidobetsu"') && yuka.body.includes('児童別の実績記録'), '月次フォルダから実績記録へ');
  assert.ok(yuka.body.includes('data-hs-kids="1"'), '担当画面のフォルダは今日の利用児童の件数枠を重ねない');
}

const yukaSpace = render('職員', '児発管', '中村 友香');
assert.ok(yukaSpace.body.includes('毎日やる') && yukaSpace.body.includes('leo-folder') && yukaSpace.body.indexOf('中村友香担当') < yukaSpace.body.indexOf('日次（毎日）'), 'スペース入り氏名も担当欄の下に4フォルダ');

const otherField = render('職員', '現場支援員', '中村文');
assert.strictEqual(otherField.direct, false);
assert.ok(!otherField.head.includes('pl-punch') && !otherField.head.includes('leo_todo_btn') && !otherField.head.includes('leo-top4'), 'ほかの職員の見出しに4ボタンを置かない');
assert.ok(otherField.head.includes('レオ（児発・放デイ）'), 'ほかの職員の見出しはレオ（児発・放デイ）のまま');
assert.ok(otherField.body.includes('leo-folder') && otherField.body.includes('日次（毎日）') && otherField.body.includes('月次（毎月）'), 'ほかの職員は4フォルダ');
assert.ok(otherField.body.includes('計画（半年ごと）') && otherField.body.includes('新規・変更時'), '4フォルダの見出し');
assert.ok(!otherField.body.includes('毎日やる') && !otherField.body.includes('中村友香担当') && !otherField.body.includes('leo6'), 'ほかの職員に以前のタイル画面を出さない');
assert.ok(!otherField.body.includes('id="home_todo"'), 'ほかの職員のレオホームにお知らせ枠を置かない');

const otherKanri = render('職員', '児発管', '齊藤連');
assert.ok(otherKanri.body.includes('leo-folder') && otherKanri.body.includes('日次（毎日）'), '児発管でも本人以外は4フォルダ');
assert.ok(otherKanri.body.includes('leo-folder-cnt">5') && otherKanri.body.includes('leo-folder-cnt">8') && otherKanri.body.includes('leo-folder-cnt">3') && otherKanri.body.includes('leo-folder-cnt">6'), '児発管のフォルダ件数は今のホームと同じ');
assert.ok(!otherKanri.body.includes('毎日やる') && !otherKanri.head.includes('pl-punch'), '児発管でも本人以外はフォルダのまま');
assert.ok(otherKanri.body.includes('id="hs_kids"') && !otherKanri.body.includes('data-hs-kids'), 'ほかの職員のフォルダ件数枠は今までどおり');
assert.ok(!otherField.body.includes('href="#leo/plan"') && !otherField.body.includes('href="#leo/jogan_list"'), '現場職員のフォルダに児発管だけのボタンは出さない');

const clerk = render('事務', '現場支援員', '宮本幸子');
assert.ok(clerk.body.includes('leo-folder') && !clerk.body.includes('毎日やる'), '事務も4フォルダのまま');

const chamuHead = render('職員', '現場支援員', '中村友香', chamu);
assert.ok(!chamuHead.head.includes('pl-punch') && !chamuHead.head.includes('leo-folder') && !chamuHead.head.includes('leo-top4') && chamuHead.head.includes('茶夢'), '茶夢の見出しは変えない');

assert.ok(html.includes('あなたへのお知らせは総合トップページだけに出し、事業所ページには出さない'), 'ほかの職員向けの現行コメントは残す');
assert.ok(html.includes("if (id === 'sknews') return renderSkNewsPage();") && html.includes("if (id === 'hitokoto') return renderHitokotoPage();"), 'ニュースとひとことの画面ルート');
assert.ok(html.includes('id="seishinkai_news"') && html.includes('id="chair_message"'), '既存のニュース・ひとこと枠へつなぐ');
assert.ok(html.includes('id="home_offices"') && html.includes('障害福祉事業'), '総合トップの事業所一覧は残す');

console.log('leo_home_yuka_restore_test ok');
