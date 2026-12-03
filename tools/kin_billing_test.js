// node tools/kin_billing_test.js — 金斗雲 請求CSV（J111/J121/J611）の形と計算の確認（合成データ）
const assert = require('assert'); const B = require('../kin_billing.js');
const office = { office_no: '2412220465', additions: [{ code: '6011', active: true, value: '+10/100' }, { code: '5175', active: true, value: '44.1%(441/1000)' }] };
const codes = [{ code: '1110', service: '身体介護', memo: '[r8取込] 身体日１．０' }, { code: '1120', service: '家事援助', memo: '[r8取込] 家事日０．５' }];
const users = [{ id: 1, name: '山田太郎', name_kana: 'ヤマダ タロウ', jukyusha_no: '1234567890', city_no: '242110', cap_amount: 9300, cap_mgmt: false, start_date: '2026-05-01' }];
const L = (d, st, en, code, units) => ({ user_id: 1, month: '2026-11', service_date: d, start_time: st + ':00', end_time: en + ':00', service_code: code, units, review: null });
const lines = [L('2026-11-02', '10:00', '11:00', '1110', 400), L('2026-11-02', '14:00', '14:30', '1120', 100), L('2026-11-09', '10:00', '11:00', '1110', 400)];
const r = B.build('202611', { office, users, lines, codes, supply: [{ user_id: 1, service: '身体介護', amount_unit: '時間', monthly_amount: 10 }], unitPrice: 10.18, regionCode: '07', today: '2026-12-04' });
assert.deepStrictEqual(r.block, []);
const b = r.bills[0]; assert.strictEqual(b.days.length, 2);
// 基本900 + 特定(40+10+40=90) = 990、処遇改善 round(990*.441)=437 → 1427
assert.strictEqual(b.units, 1427); assert.strictEqual(b.cost, Math.floor(1427 * 10.18)); assert.strictEqual(b.burden, Math.min(Math.floor(b.cost / 10), 9300)); assert.strictEqual(b.benefit, b.cost - b.burden);
assert.deepStrictEqual(r.claim[0].slice(0, 11), ['1', '1', '0', String(r.claim.length - 2), 'J11', '0', '2412220465', '0', '1', '202612', '']);
const kinds = r.claim.slice(1, -1).map(x => x[2] + x[3]); assert.deepStrictEqual(kinds.slice(0, 2), ['J11101', 'J11102']);
assert.ok(kinds.includes('J12101') && kinds.includes('J12102') && kinds.includes('J12103') && kinds.includes('J12104') && kinds.includes('J12105'));
assert.strictEqual(r.claim.find(x => x[2] === 'J121' && x[3] === '03').length, 11 + 2);
const j = r.jisseki.slice(1, -1); assert.strictEqual(j[0][3], '01'); assert.strictEqual(j[0].length, 172 + 2); assert.strictEqual(j[0][1 + 16], '00200'); assert.strictEqual(j[0][1 + 24], '00050');
assert.strictEqual(j.filter(x => x[3] === '02').length, 3); const d1 = j.filter(x => x[3] === '02')[0]; assert.strictEqual(d1[1 + 11], '111000'); assert.strictEqual(d1[1 + 14], '1000'); assert.strictEqual(d1[1 + 15], '1100'); assert.strictEqual(d1[1 + 16], '0100');
assert.strictEqual(j.filter(x => x[3] === '02')[1][1 + 11], '112000'); assert.strictEqual(j.filter(x => x[3] === '02')[1][1 + 16], '0050');
// 家事の契約支給量がないので警告
assert.ok(r.warn.some(w => /家事援助の契約支給量/.test(w)));
// 必須項目が欠けると作らない
const r2 = B.build('202611', { office, users: [{ ...users[0], city_no: null, jukyusha_no: '' }], lines, codes, supply: [], unitPrice: 10.18, regionCode: '07' });
assert.ok(r2.block.length >= 2);
console.log('ok'); 
