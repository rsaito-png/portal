// 児発→放デイ（小学校入学）で期を3/31で切る：leo.js の planCutForSchool と SQL leo_plan_term_end が同じ考え方か確かめる（見本の名前だけ）
const fs = require('fs'), assert = require('assert');
const src = fs.readFileSync(__dirname + '/../leo.js', 'utf8');
const grab = n => { const i = src.indexOf('function ' + n + '('); assert.ok(i >= 0, n); return src.slice(i, src.indexOf('\n}', i) + 2); };
const isoD = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const planDates = (y, m) => ({ start: new Date(y, m - 1, 1), end: new Date(y, m + 5, 0) });
eval('var PLAN_SCHOOL = {};' + ['planSchoolEntry', 'planSchoolSet', 'planSchoolOf', 'planCutForSchool', 'planSchoolNote'].map(grab).join('\n'));
assert.strictEqual(planSchoolEntry('2020/08/04'), '2027-04-01');
assert.strictEqual(planSchoolEntry('2020-04-01'), '2026-04-01');
assert.strictEqual(planSchoolEntry('2020-04-02'), '2027-04-01');
planSchoolSet([{ name: '児童 A', kind: '児発' }, { name: '児童B', kind: '放デイ', birth_date: '2020-08-04' }, { name: '児童C', kind: '児発', birth_date: '2022-06-16' }], [{ name: '児童A', birth: '2020/08/04' }]);
const end = (c, y, m) => isoD(planCutForSchool(planDates(y, m), c).end);
assert.strictEqual(end('児童 A', 2026, 11), '2027-03-31');   // 11/1〜 → 3/31 で切る
assert.strictEqual(end('児童 A', 2027, 4), '2027-09-30');    // 4/1〜 は放デイの期（そのあと10/1）
assert.strictEqual(end('児童 A', 2026, 10), '2027-03-31');   // 10/1〜 はもともと3/31まで
assert.strictEqual(end('児童B', 2026, 11), '2027-04-30');    // 放デイの子は変えない
assert.strictEqual(end('児童C', 2026, 11), '2027-04-30');    // 入学がまだ先の児発の子は変えない
assert.ok(planSchoolNote(planCutForSchool(planDates(2026, 11), '児童 A'), '児童 A').includes('3月31日まで'));
assert.ok(planSchoolNote(planDates(2027, 4), '児童 A').includes('サービス種別'));
assert.ok(/birth_date/.test(fs.readFileSync(__dirname + '/../supabase/leo_plan_shugaku.sql', 'utf8')));
console.log('leo_plan_shugaku_test ok');
