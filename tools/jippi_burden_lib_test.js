// 実費請求の利用料の自動計算（jippi_burden_lib.js）。架空の児童だけ。 実行: node tools/jippi_burden_lib_test.js
const B = require('../jippi_burden_lib.js'), J = require('../jogan_uke_lib.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; }; const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ' ' + JSON.stringify(a));
const kids = [{ name: '無償 A', cap_monthly: 4600, mushouka: true }, { name: '管理レオ B', cap_monthly: 4600, mushouka: false }, { name: '他所 C', cap_monthly: 4600, mushouka: false }, { name: 'なし D', cap_monthly: 37200, mushouka: false }, { name: 'なし E', cap_monthly: 4600, mushouka: false }, { name: '結果なし F', cap_monthly: 4600, mushouka: false }, { name: '欠け G', cap_monthly: 4600, mushouka: false }];
const kanri = [{ child: '管理レオ B', pattern: 'A', active: true }, { child: '他所 C', pattern: 'B', active: true }, { child: '結果なし F', pattern: 'A', active: true }, { child: '無償 A', pattern: 'none', active: true }, { child: 'なし D', pattern: 'none', active: true }];
const res = (child, version, after, extra) => Object.assign({ child, version, is_test: false, provisional: false, lines: [{ office_id: 'leo', after }, { office_id: '1', after: 0 }] }, extra || {});
const out = B.compute({
  children: kids, kanri,
  results: [res('管理レオ B', 1, 4600), res('管理レオ B', 2, 3000, { provisional: true }), res('管理レオ B', 3, 9999, { is_test: true })],
  kmonth: [{ child: '他所 C', leo_burden: 1273 }],
  costs: { '無償 A': { cost: 50000 }, '管理レオ B': { cost: 76384 }, '他所 C': { cost: 12732 }, 'なし D': { cost: 24180 }, 'なし E': { cost: 102543 }, '結果なし F': { cost: 75555 }, '欠け G': { cost: 5000, ask: ['2026-11-05 開始・終了の時刻がありません'] }, '台帳なし': { cost: 1000 } },
});
eq([out['無償 A'].amount, out['無償 A'].state], [0, 'ok'], '無償化は0円');
eq([out['管理レオ B'].amount, out['管理レオ B'].state], [3000, 'ok'], 'レオが管理：テストでない最新の版（見込み）のレオの管理後');
ok(out['管理レオ B'].source.includes('第2版') && out['管理レオ B'].source.includes('見込み') && out['管理レオ B'].note.includes('見込み'), 'レオが管理：版と見込みを示す');
eq([out['他所 C'].amount, out['他所 C'].state], [1273, 'ok'], '他所が管理：管理結果のレオの負担額');
eq(out['なし D'].amount, 2418, '管理なし：総費用額の1割（切り捨て）');
eq(out['なし E'].amount, 4600, '管理なし：上限を超えるときは上限');
eq([out['結果なし F'].amount, out['結果なし F'].state, out['結果なし F'].ref], [null, 'wait', 4600], 'レオが管理で結果票なし：入れない・待ち・参考の値');
ok(out['結果なし F'].note.includes('結果票'), '結果票なしの注意');
eq([out['欠け G'].amount, out['欠け G'].state], [null, 'warn'], '記録の欠け：入れない・要確認');
eq([out['台帳なし'].amount, out['台帳なし'].state], [null, 'warn'], '台帳にない児童：入れない');
const out2 = B.compute({ children: kids, kanri, results: [], kmonth: [{ child: '他所 C', leo_burden: null }], costs: { '他所 C': { cost: 1 } } });
eq([out2['他所 C'].amount, out2['他所 C'].state, out2['他所 C'].note.startsWith('結果票待ち')], [null, 'wait', true], '他所が管理で管理結果なし：結果票待ち');
eq(B.compute({ children: kids, kanri: [{ child: '他所 C', pattern: 'B', active: false }], results: [], kmonth: [], costs: { '他所 C': { cost: 12732 } } })['他所 C'].amount, 1273, '管理の設定が無効なら管理なし扱い');
eq(J.burdenOf(24180, 37200, false), out['なし D'].amount, 'jogan_uke_lib の burdenOf と同じ');
if (fails) { console.error(fails + '件失敗'); process.exit(1); } console.log('jippi_burden_lib_test: ok');
