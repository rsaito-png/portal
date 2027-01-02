// あや先生の時間の貯金。見本の数字は変えない。node tools/leo_aya_test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');
const sandbox = { console, localStorage: { getItem() { return null; }, setItem() {} } };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'leo_aya.js'), 'utf8'), sandbox, { filename: 'leo_aya.js' });

const seed = sandbox.leoAyaSeed;
assert.strictEqual(seed.rows.find(r => r.date === '6月25日').time, '30分');
assert.strictEqual(seed.rows.find(r => r.date === '7月7日').time, '1時間30分');
assert.ok(seed.rows.find(r => r.date === '7月2日').digest.includes('2時間30分'));
assert.ok(seed.rows.find(r => r.date === '9月24日').digest.includes('★合計1時間'));
assert.ok(seed.rows.find(r => r.date === '10月15日').digest.includes('◆合計1時間'));
assert.strictEqual(seed.side[0].date, '9月2日');
assert.strictEqual(seed.side[0].time, '1時間');
assert.ok(seed.obon.includes('6時間'));
assert.strictEqual(sandbox.leoAyaMins('30分'), 30);
assert.strictEqual(sandbox.leoAyaMins('1時間30分'), 90);
assert.strictEqual(sandbox.leoAyaMins('7月15日\n2時間30分'), 150);
assert.strictEqual(sandbox.leoAyaLabel(90), '1時間30分');

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.ok(html.includes('leo_aya.js'), 'あや先生の画面を読む');
assert.ok(html.includes("n !== 'あや先生'"), '担当欄のあや先生ボタンは中村友香の並びに出す');
assert.ok(html.includes("meHome === '中村文'"), 'あや先生本人のホームにもボタンを出す');
const aya = fs.readFileSync(path.join(root, 'leo_aya.js'), 'utf8');
assert.ok(aya.includes("meName() === '中村文'"), '中村文は見られる');
assert.ok(aya.includes('if (!isYuka()) return'), '直すのは中村友香だけ');
assert.ok(!aya.includes('使った時間は、表に時間まで書いてある消化'), '表の上の説明文を出さない');
assert.ok(!aya.includes('見るだけです'), '見るだけの説明文も出さない');
const meal = fs.readFileSync(path.join(root, 'leo_mealcount.js'), 'utf8');
assert.ok(meal.includes('table.mc-t td{height:22mm}'), '印刷の日付マスだけ高くする');
assert.ok(!meal.includes('th,table.mc-t td{border:1px solid #333;padding:6px 4px;height:22mm}'), '印刷の曜日行を日付と同じ高さにしない');
const sql = fs.readFileSync(path.join(root, 'supabase/leo_aya_bank.sql'), 'utf8');
assert.ok(sql.includes('中村友香') && sql.includes('中村文'), 'SQLの案は見る人と直す人を分ける');
console.log('leo_aya_test: ok');
