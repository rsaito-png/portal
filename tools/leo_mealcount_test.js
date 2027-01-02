// レオの食事人数カレンダー。node tools/leo_mealcount_test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');
const sandbox = { console, JP_HOLIDAYS: new Set(['2027-01-01', '2027-01-11']) };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'leo_shift.js'), 'utf8'), sandbox, { filename: 'leo_shift.js' });
vm.runInContext(fs.readFileSync(path.join(root, 'leo_mealcount.js'), 'utf8'), sandbox, { filename: 'leo_mealcount.js' });

const M = sandbox;
const EXPECT = {
  '2027-01-04': { children: 1, adults: 2 },
  '2027-01-05': { children: 0, adults: 1 },
  '2027-01-06': { children: 1, adults: 2 },
  '2027-01-07': { children: 1, adults: 2 },
  '2027-01-08': { children: 3, adults: 3 },
  '2027-01-12': { children: 0, adults: 1 },
  '2027-01-13': { children: 1, adults: 2 },
  '2027-01-14': { children: 0, adults: 1 },
  '2027-01-15': { children: 1, adults: 2 },
  '2027-01-18': { children: 2, adults: 2 },
  '2027-01-19': { children: 1, adults: 1 },
  '2027-01-20': { children: 1, adults: 2 },
  '2027-01-21': { children: 0, adults: 1 },
  '2027-01-22': { children: 1, adults: 2 },
  '2027-01-25': { children: 2, adults: 2 },
  '2027-01-26': { children: 0, adults: 1 },
  '2027-01-27': { children: 1, adults: 2 },
  '2027-01-28': { children: 0, adults: 1 },
  '2027-01-29': { children: 1, adults: 2 },
};

assert.strictEqual(M.leoMealOverlapsLunch('11:00', '14:00'), true, '11:00ちょうどに来る子は数える');
assert.strictEqual(M.leoMealOverlapsLunch('10:30', '14:00'), true);
assert.strictEqual(M.leoMealOverlapsLunch('12:00', '16:00'), true, '12:00開始は昼食にかかる');
assert.strictEqual(M.leoMealOverlapsLunch('13:00', '15:00'), false, '13:00ちょうどに来る子は数えない');
assert.strictEqual(M.leoMealOverlapsLunch('10:00', '13:00'), true, '13:00ちょうどに帰る子は数える');
assert.strictEqual(M.leoMealOverlapsLunch('10:00', '11:00'), false, '11:00ちょうどに帰る子は数えない');
assert.strictEqual(M.leoMealOverlapsLunch('15:00', '17:00'), false);
assert.ok(M.leoMealBringsOwnLunch({ child: '児童F（おにぎり持参）', note: '⚠ 保護者の備考：お弁当（おにぎり）を持たせます' }));
assert.ok(!M.leoMealBringsOwnLunch({ child: '児童A', note: '午前の部' }));

const pack = M.leoMealCountDemoPack('2027-01');
pack.holidays = sandbox.JP_HOLIDAYS;
const days = M.leoMealMonthCounts('2027-01', pack);
assert.strictEqual(days.length, 31);
days.forEach(d => {
  const exp = EXPECT[d.day];
  if (!exp) {
    assert.ok(d.closed, d.day + ' は空欄');
    assert.strictEqual(d.children, 0);
    assert.strictEqual(d.adults, 0);
    return;
  }
  assert.ok(!d.closed, d.day + ' は開所');
  assert.strictEqual(d.children, exp.children, d.day + ' 子ども');
  assert.strictEqual(d.adults, exp.adults, d.day + ' おとな');
});
assert.ok(!days.find(d => d.day === '2027-01-08').childNames.some(n => /おにぎり/.test(n)), 'おにぎり持参は子どもから外す');
assert.ok(days.find(d => d.day === '2027-01-04').childNames.length === 1, '11:00開始の子を数える');
assert.ok(!days.find(d => d.day === '2027-01-04').childNames.includes('児童C'), '休みとカレンダー削除は数えない');

const html = M.leoMealMonthHtml('2027-01', pack, {});
assert.ok(html.includes('2027年1月'));
assert.ok(html.includes('食事人数'));
assert.ok(html.includes('子ども 3'));
assert.ok(html.includes('おとな 3'));
assert.ok(html.includes('子ども 1'));
assert.ok(html.includes('おとな 1'));
assert.ok(html.includes('印刷'));
assert.ok(!html.includes('見本です。ホームのボタンはまだ置いていません'), '表の上の説明文は出さない');
assert.ok(!html.includes('子どもは11:00〜13:00にいる利用の子です'), '表の下の説明文は出さない');
assert.ok(!html.includes('児童F'), '人数表に児童名は出さない');

const hiddenOnly = {
  events: [
    { day: '2027-01-06', kind: '利用', child: '児童Z', start_time: '11:00', end_time: '14:00', source: 'portal', title: 'カレンダーで削除', note: 'カレンダーで削除' },
  ],
  shift: { staff: [], base: [], days: [] },
  holidays: sandbox.JP_HOLIDAYS,
};
assert.strictEqual(M.leoMealDayCount('2027-01-06', hiddenOnly).children, 0, '画面に出ない保存データは数えない');

const abs = {
  events: [
    { day: '2027-01-06', kind: '利用', child: '児童Z', start_time: '11:00', end_time: '14:00', source: 'portal' },
    { day: '2027-01-06', kind: '休み', child: '児童Z', source: 'portal', title: '欠席（欠席時対応加算）' },
  ],
  shift: { staff: [], base: [], days: [] },
  holidays: sandbox.JP_HOLIDAYS,
};
assert.strictEqual(M.leoMealDayCount('2027-01-06', abs).children, 0, '欠席の子は数えない');

const arrive13 = {
  events: [{ day: '2027-01-06', kind: '利用', child: '児童Z', start_time: '13:00', end_time: '15:00', source: 'portal' }],
  shift: { staff: [], base: [], days: [] },
  holidays: sandbox.JP_HOLIDAYS,
};
assert.strictEqual(M.leoMealDayCount('2027-01-06', arrive13).children, 0);

const leave13 = {
  events: [{ day: '2027-01-06', kind: '利用', child: '児童Z', start_time: '10:30', end_time: '13:00', source: 'portal' }],
  shift: { staff: [], base: [], days: [] },
  holidays: sandbox.JP_HOLIDAYS,
};
assert.strictEqual(M.leoMealDayCount('2027-01-06', leave13).children, 1);

const idx = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const cfg = fs.readFileSync(path.join(root, 'config.js'), 'utf8');
assert.ok(idx.includes('leo_mealcount.js'), '食事人数の脚本を読む');
assert.ok(cfg.includes("'食事人数'"), '中村友香担当に食事人数ボタンを置く');
assert.ok(cfg.includes('#leo/mealcount'), '食事人数ボタンは表の画面へ');
assert.ok(cfg.includes("'あや先生'") && cfg.includes('#leo/aya'), 'あや先生ボタンを置く');
assert.ok(!idx.includes('id="leo_home_mealcount"'), '月間カレンダーの下には表を置かない');
assert.ok(idx.includes("n !== '食事人数' && n !== 'あや先生' && n !== '送迎用職員の顔写真'"), '食事人数・あや先生・顔写真は中村友香だけ');
assert.ok(cfg.includes("'緊急連絡'"), '緊急連絡は消さない');
assert.ok(fs.readFileSync(path.join(root, 'leo_mealcount.js'), 'utf8').includes('.mc-k,.mc-a{color:#333}'), '子どもの数字はおとなと同じ黒');
const kin = fs.readFileSync(path.join(root, 'kin.js'), 'utf8');
assert.ok(!kin.includes('mealcount') && !kin.includes('食事人数'), '金斗雲の見た目は変えない');

console.log('leo_mealcount_test: ok');
