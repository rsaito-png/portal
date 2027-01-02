// あや先生の時間。node tools/leo_aya_test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');
const sandbox = {
  console,
  localStorage: { getItem() { return null; }, setItem() {} },
  JP_HOLIDAYS: new Set(['2026-07-20', '2026-08-11', '2026-09-21', '2026-09-22', '2026-09-23', '2026-10-12', '2026-11-03', '2026-11-23', '2027-01-01', '2027-01-11']),
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'leo_aya.js'), 'utf8'), sandbox, { filename: 'leo_aya.js' });

assert.strictEqual(sandbox.leoAyaMins('30分'), 30);
assert.strictEqual(sandbox.leoAyaMins('1時間30分'), 90);
assert.strictEqual(sandbox.leoAyaLabel(90), '1時間30分');
assert.strictEqual(sandbox.leoAyaAuto(sandbox.leoAyaDemoWork, '2027-01-08').used, 60);
assert.strictEqual(sandbox.leoAyaAuto(sandbox.leoAyaDemoWork, '2027-01-12').saved, 90);
assert.strictEqual(sandbox.leoAyaAuto(sandbox.leoAyaDemoWork, '2027-01-19').saved, 30);
assert.strictEqual(sandbox.leoAyaAuto(sandbox.leoAyaDemoWork, '2027-01-26').saved, 90);

const rows = sandbox.leoAyaBuild();
const by = Object.fromEntries(rows.map(r => [r.day, r]));
assert.strictEqual(by['2026-06-25'].saved, 30);
assert.strictEqual(by['2026-10-06'].saved, 90);
assert.strictEqual(by['2026-12-01'].saved, 90);
assert.ok(!by['2026-12-08'], '12月はドライブの数字だけ');
assert.strictEqual(by['2026-12-18'].used, 60);
assert.strictEqual(by['2026-12-23'].used, null);
assert.strictEqual(by['2027-01-08'].used, 60);
assert.strictEqual(by['2027-01-12'].saved, 90);
assert.strictEqual(by['2027-01-19'].saved, 30);
assert.strictEqual(by['2027-01-26'].saved, 90);

const carry = sandbox.leoAyaCarry();
assert.strictEqual(carry.mins, 450);
const fifo = sandbox.leoAyaFifo();
assert.strictEqual(fifo.byDay['2027-01-08'].from[0].label, '前年の残り');
assert.strictEqual(fifo.byDay['2027-01-08'].from[0].mins, 60);
assert.strictEqual(fifo.lots.find(x => x.key === 'carry').left, 390);
assert.strictEqual(sandbox.leoAyaLeft(), 600);
assert.strictEqual(sandbox.leoAyaLabel(sandbox.leoAyaLeft()), '10時間');

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.ok(html.includes('leo_aya.js'), 'あや先生の画面を読む');
assert.ok(html.includes("n !== 'あや先生'"), '担当欄のあや先生ボタンは中村友香の並びに出す');
assert.ok(html.includes("meHome === '中村文'"), 'あや先生本人のホームにもボタンを出す');
const aya = fs.readFileSync(path.join(root, 'leo_aya.js'), 'utf8');
assert.ok(aya.includes("const AYA = '中村文'") && aya.includes('isAya'), '中村文は見られる');
assert.ok(aya.includes('if (!isYuka()) return'), '直すのは中村友香だけ');
assert.ok(aya.includes('前年の残り'), '前年の残りを出す');
assert.ok(!aya.includes('使った時間は、表に時間まで書いてある消化'), '表の上の説明文を出さない');
assert.ok(!aya.includes('見るだけです'), '見るだけの説明文も出さない');
const meal = fs.readFileSync(path.join(root, 'leo_mealcount.js'), 'utf8');
assert.ok(meal.includes('table.mc-t td{height:22mm}'), '印刷の日付マスだけ高くする');
assert.ok(!meal.includes('th,table.mc-t td{border:1px solid #333;padding:6px 4px;height:22mm}'), '印刷の曜日行を日付と同じ高さにしない');
console.log('leo_aya_test: ok');
