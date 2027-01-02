// レオ 送迎のメモの画像（node tools/leo_transport_note_image_test.js）。公開リポジトリ向け。実名と実画像は使わない。
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const leo = fs.readFileSync(path.join(root, 'leo.js'), 'utf8');
const sql = fs.readFileSync(path.join(root, 'supabase/leo_transport_note_image.sql'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const kin = fs.readFileSync(path.join(root, 'kin.js'), 'utf8');
const chamu = fs.readFileSync(path.join(root, 'chamu.js'), 'utf8');

assert.ok(sql.includes("add column if not exists transport_note_image"), '列を足す');
assert.ok(sql.includes('leo-transport-notes'), '専用バケット');
assert.ok(/public\s*=\s*false/.test(sql) || sql.includes("false,"), '非公開バケット');
assert.ok(sql.includes("'leo-transport-notes'") && sql.includes('false'), 'public false');
assert.ok(sql.includes("my_office() = 'レオ'"), 'レオ職員が読める');
assert.ok(sql.includes("can_manage_for('レオ')"), '置くのはレオの管理側');
assert.ok(!/update\s+public\.leo_child_info[\s\S]*transport_note\s*=/.test(sql), 'メモ本文は更新しない');
assert.ok(!sql.includes('transport_note ='), 'メモ本文の代入はない');
assert.ok(sql.includes('notify pgrst'), 'スキーマ再読込');
assert.ok(sql.includes('SQL Editor'), '適用手順');

assert.ok(leo.includes('leo-transport-notes'), '画面は専用バケットを使う');
assert.ok(leo.includes('/storage/v1/object/authenticated/'), 'ログイン付きで画像を読む');
assert.ok(!leo.includes('/storage/v1/object/public/leo-transport-notes'), '公開URLは使わない');
assert.ok(leo.includes('transport_note_image'), '画像パスを扱う');
assert.ok(leo.includes('data-f="transport_note"'), 'メモ本文の欄は残す');
assert.ok(leo.includes('uiTnImgHtml'), '送迎のメモの下に画像欄');
assert.ok(leo.includes("if (name === 'userinfo') await uiTnImgShow()"), '表示のあと画像を読む');
assert.ok(html.includes('leo.js?v=20270102tnimg'), 'キャッシュ更新');
assert.ok(!kin.includes('leo-transport-notes') && !chamu.includes('leo-transport-notes'), '金斗雲・茶夢は変えない');
assert.ok(!kin.includes('transport_note_image') && !chamu.includes('transport_note_image'), '他事業所の画面に画像列を出さない');

console.log('leo_transport_note_image_test ok');
