// レオ「送迎用職員の顔写真」。中村友香担当だけ。公開URLなし。node tools/leo_sougei_staff_test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const cfg = fs.readFileSync(path.join(root, 'config.js'), 'utf8');
const js = fs.readFileSync(path.join(root, 'leo_sougei_staff.js'), 'utf8');
const sql = fs.readFileSync(path.join(root, 'supabase/leo_sougei_staff.sql'), 'utf8');
const leo = fs.readFileSync(path.join(root, 'leo.js'), 'utf8');
const kin = fs.readFileSync(path.join(root, 'kin.js'), 'utf8');
const chamu = fs.readFileSync(path.join(root, 'chamu.js'), 'utf8');
const gitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');

const cfgWin = {};
vm.runInNewContext(cfg, { window: cfgWin });
const office = cfgWin.PORTAL_CONFIG.offices.find(o => o.id === 'leo');
const tile = office.tiles.find(t => t[1] === '送迎用職員の顔写真');
assert.ok(tile, 'タイルがある');
assert.strictEqual(tile[2], '#leo/sougei_staff');
assert.ok(office.who[0][1].includes('送迎用職員の顔写真'), '中村友香担当に置く');
assert.ok(office.who[0][1].includes('送迎用職員の顔写真'), '担当欄に残す');
assert.ok(!office.who[1][1].includes('送迎用職員の顔写真'), '事務担当には置かない');
assert.ok(!office.groups.some(g => g[2].includes('送迎用職員の顔写真')), '現場・事務計画には重ねない');
assert.ok(!/leo-sougei-staff|sougei_staff/.test(kin) && !/leo-sougei-staff|sougei_staff/.test(chamu), '金斗雲・茶夢は変えない');

assert.ok(html.includes('leo_sougei_staff.js?v=20270102ssp5'), '画面のJSを読む');
assert.ok(js.includes("return me === '中村友香'"), '顔写真の画面は中村友香だけ');
assert.ok(js.includes('ssp-tbl') && !js.includes('ssp-empty'), '表は2列で、下の空行は置かない');
assert.ok(html.includes("送迎用職員の顔写真': '送迎用<br>職員の顔写真'"), 'ボタン名の改行');
assert.ok(html.includes('config.js?v=20270102who1'), '設定のキャッシュ更新');
assert.ok(leo.includes("name === 'sougei_staff'"), '表示のあと写真を読む');

assert.ok(js.includes("LEO_VIEWS.sougei_staff"), 'ルートがある');
assert.ok(js.includes('/storage/v1/object/authenticated/'), 'ログイン付きで写真を読む');
assert.ok(!js.includes('/storage/v1/object/public/'), '公開URLは使わない');
assert.ok(js.includes('leo-sougei-staff'), '専用の非公開バケット');
assert.ok(js.includes('window.print()'), 'ブラウザ印刷');
assert.ok(js.includes('sspSaveNew'), '新しい職員を足せる');
assert.ok(js.includes('sspMove'), '並びを直せる');
assert.ok(js.includes('sspSaveEdit'), '名前を直せる');
assert.ok(js.includes('ssp_sub_in') && js.includes('leo_sougei_staff_meta'), 'レオ職員の下の行を直せる');
assert.ok(js.includes('齊藤　連') && js.includes('中村　友香') && js.includes('中村　文') && js.includes('下村　恵子'), '最初の4人');
assert.ok(js.includes('山下　透和くんの送迎（毎週金曜日）'), '見出しの下の行');
assert.ok(!js.includes('local-sougei-staff/saito.png') || js.includes('demo_photo'), '見本写真は公開置き場に固定しない');

assert.ok(sql.includes("public = false") || sql.includes('false,'), 'バケットは非公開');
assert.ok(sql.includes("'leo-sougei-staff'"), 'バケット名');
assert.ok(sql.includes('enable row level security'), 'RLS');
assert.ok(sql.includes('leo_sougei_staff_ok'), '見てよい人を関数で絞る');
assert.ok(sql.includes('leo_sougei_staff_meta') && sql.includes('山下　透和くんの送迎（毎週金曜日）'), '下の行の初期文言');
assert.ok(sql.includes('中村友香'), '本人も読める');
assert.ok(!sql.includes('storage/v1/object/public'), 'SQLも公開URLを作らない');
assert.ok(gitignore.includes('local-sougei-staff/'), '手元の写真フォルダはコミットしない');
assert.ok(!fs.existsSync(path.join(root, 'img/sougei-staff')), '公開imgに顔写真を置かない');

const homeSrc = html.slice(html.indexOf('const hideFromHome'), html.indexOf('async function leoHomeStatus'));
function render(role, duty, name) {
  const sbx = {
    DUTY: duty, ROLE: role, IS_CHAIR: false,
    MY_FULL_NAME: String(name || '').replace(/[\s　]/g, ''),
    canManage: () => role === '事務' || duty === '管理者' || duty === '児発管',
    canLeoHomeTodo: () => role === '事務' || duty === '管理者' || duty === '児発管' || String(name || '').replace(/[\s　]/g, '') === '中村友香',
    office,
  };
  vm.runInNewContext(homeSrc + '\nthis.body = leoHomeBody(office);', sbx);
  return sbx.body;
}
const yuka = render('職員', '児発管', '中村友香');
assert.ok(yuka.includes('中村友香担当') && yuka.includes('href="#leo/sougei_staff"') && yuka.includes('送迎用<br>職員の顔写真'), 'ゆか先生の担当欄にボタン');
const other = render('職員', '現場支援員', '中村文');
assert.ok(!other.includes('href="#leo/sougei_staff"') && !other.includes('中村友香担当'), 'ほかのレオ職員のホームには出さない');
const kanri = render('職員', '児発管', '齊藤連');
assert.ok(!kanri.includes('毎日やる') && !kanri.includes('href="#leo/sougei_staff"'), 'ほかの児発管ホームにも出さない');

console.log('leo_sougei_staff_test ok');
