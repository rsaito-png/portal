// 日誌の利用児童カードの個別支援計画：次の期の計画書を先に作っても、開始日までは前の期（node tools/leo_child_plan_current_test.js）
const fs = require('fs'), assert = require('assert');
const src = fs.readFileSync(__dirname + '/../leo.js', 'utf8');
const grab = n => { const i = src.indexOf('function ' + n + '('); assert.ok(i >= 0, n); return src.slice(i, src.indexOf('\n}\n', i) + 3); };
const leoReiwaFromIso = x => x, leoPlanMarkupPlain = x => x;
eval(grab('leoKidPlanFromLeoPlan')); eval(grab('leoCurrentKidPlans'));
const P = (t, s, e) => ({ child: '児童M', term_no: t, start_on: s, end_on: e, honan: '本文' + t });
// 前の期（2期）は計画書上 4/30 まで。次の期（3期）は 4/1 から
const plans = [P(1, '2026-05-01', '2026-10-31'), P(2, '2026-11-01', '2027-04-30'), P(3, '2027-04-01', '2027-09-30')];
assert.strictEqual(leoCurrentKidPlans(plans, '2026-12-08')[0].term, '2期');
assert.strictEqual(leoCurrentKidPlans(plans, '2027-03-31')[0].term, '2期');
assert.strictEqual(leoCurrentKidPlans(plans, '2027-04-01')[0].term, '3期');
assert.strictEqual(leoCurrentKidPlans(plans.slice().reverse(), '2027-03-15')[0].term, '2期');
assert.strictEqual(leoCurrentKidPlans([P(2, '2027-04-01', ''), P(3, '2027-10-01', '')], '2027-01-01')[0].term, '2期');
console.log('leo_child_plan_current_test ok');
