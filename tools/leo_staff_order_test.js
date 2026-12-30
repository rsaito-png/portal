// レオの職員名の並び（ゆか先生指定）。カレンダーの職員選択に下村　恵子が出ること。
// node tools/leo_staff_order_test.js
const assert = require('assert');
const D = require('../leo_driver.js');
global.leoListedStaff = D.leoListedStaff;
global.leoPickerNames = D.leoPickerNames;
global.leoSortStaffNames = D.leoSortStaffNames;
global.leoSortStaffRows = D.leoSortStaffRows;
const S = require('../leo_shift.js');

const WANT = ['齊藤　連', '中村　友香', '中村　文', '下村　恵子', '横田　祥', '安藤　尚子', '加藤　幸弘'];
const MIXED = ['安藤　尚子', '横田　祥', '下村　恵子', '加藤　幸弘', '中村　文', '中村　友香', '保護者', '齊藤　連'];

assert.deepStrictEqual(D.leoSortStaffNames(MIXED), WANT.concat(['保護者']));
assert.deepStrictEqual(D.leoPickerNames(MIXED.concat(['宮本　幸子', '河合　尚美'])), WANT.concat(['保護者']));
assert.ok(!D.leoPickerNames(MIXED.concat(['宮本　幸子', '河合　尚美'])).some(n => /宮本|河合/.test(n)));

const kata = D.driverOptionsHtml(WANT.concat(['保護者']), '');
WANT.concat(['保護者']).forEach((n, i, all) => {
  if (!i) return;
  assert.ok(kata.indexOf(all[i - 1]) < kata.indexOf(n), kata);
});
assert.ok(kata.includes('下村　恵子'));
assert.ok(kata.includes('加藤　幸弘'));

function optionNames(html) {
  return [...html.matchAll(/<option value="([^"]*)"/g)].map(m => m[1]).filter(Boolean);
}

// 予定・カレンダーの職員選択。下村さんはシフト表にいない常勤と同じ扱いで、毎日候補に出る。
const shift = {
  staff: [
    { user_id: 'f', name: '中村　文' },
    { user_id: 'k', name: '加藤　幸弘' },
    { user_id: 'a', name: '安藤　尚子' },
    { user_id: 'y', name: '横田　祥' },
  ],
  base: [
    { user_id: 'f', dow: 3, start: '14:00', end: '17:00' },
    { user_id: 'k', dow: 3, start: '11:00', end: '14:00' },
    { user_id: 'a', dow: 1, start: '11:00', end: '14:00' },
    { user_id: 'y', dow: 1, start: '10:00', end: '12:00' },
  ],
  days: [],
};
const staffPick = D.leoPickerNames(['中村　友香', ...WANT, '保護者', '宮本　幸子', '河合　尚美']);
const calHtml = S.shiftOptionsHtml(staffPick, shift, '2026-12-30', '15:00', '');
const calNames = optionNames(calHtml);
assert.ok(calNames.includes('下村　恵子'), 'カレンダーの職員選択に下村　恵子が出る: ' + calNames.join('、'));
assert.ok(!calNames.some(n => /宮本|河合/.test(n)), calNames.join('、'));
assert.ok(calHtml.includes('<optgroup label="シフト外">'), calHtml);
const mainHtml = calHtml.split('<optgroup')[0];
const mainNames = optionNames(mainHtml);
assert.deepStrictEqual(mainNames, ['齊藤　連', '中村　友香', '中村　文', '下村　恵子', '保護者']);
const otherNames = optionNames(calHtml.slice(calHtml.indexOf('シフト外')));
assert.deepStrictEqual(otherNames, ['横田　祥', '安藤　尚子', '加藤　幸弘']);

const nikki = S.shiftOptionsHtml(WANT.concat(['保護者']), shift, '2026-12-30', '10:20', '');
assert.ok(optionNames(nikki).includes('下村　恵子'));

console.log('leo_staff_order_test: ok');
console.log('カレンダー候補: ' + calNames.join('、'));
