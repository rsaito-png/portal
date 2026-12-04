// node tests/jogan_steps_check.js — 上限管理の工程（leo_jogan_steps.js）の判定。名前は見本
const path = require('path'), assert = require('assert'), fs = require('fs');
const root = path.join(__dirname, '..');
const ST = require(path.join(root, 'leo_jogan_steps.js'));
let state = 'ready';
globalThis.leoJoganSend = { childStatus: () => ({ state, docs: state === 'sent' ? [{ state: 'sent' }] : [] }) };
const lab = x => x.steps.map(s => s.state).join(',');
const cost = (n, ask) => ({ cost: ask && ask.length ? n : n, ask: ask || [], warn: [] });

// 他社が管理（B）
let D = { costs: { 'B子': cost(12000) }, months: [], jippi: [] };
let x = ST.childSteps(D, { name: 'B子', pattern: 'B' });
assert.strictEqual(lab(x), 'done,now,fut,fut'); assert.strictEqual(x.btn.label, '送る');
D.costs['B子'] = cost(10000, ['11/5 時間なし']);
x = ST.childSteps(D, { name: 'B子', pattern: 'B' });
assert.strictEqual(lab(x), 'ask,fut,fut,fut', '要確認のあいだは送らない'); assert.notStrictEqual(x.btn.label, '送る'); assert.deepStrictEqual(x.askList, ['11/5 時間なし']);
D.costs = {}; x = ST.childSteps(D, { name: 'B子', pattern: 'B' });
assert.strictEqual(x.steps[0].state, 'ask', '記録なしも要確認');
D.costs['B子'] = cost(12000); state = 'sent';
x = ST.childSteps(D, { name: 'B子', pattern: 'B' });
assert.strictEqual(lab(x), 'done,done,now,fut'); assert.strictEqual(x.btn.label, '取り込む');
D.months = [{ child: 'B子', result_kind: 2, leo_burden: 1200 }];
x = ST.childSteps(D, { name: 'B子', pattern: 'B' });
assert.strictEqual(lab(x), 'done,done,done,now'); assert.strictEqual(x.btn.label, '実費へ'); assert.strictEqual(x.done, false);
D.jippi = [{ child: 'B子', burden: 1200 }];
x = ST.childSteps(D, { name: 'B子', pattern: 'B' });
assert.strictEqual(x.done, true, '実費請求に入ったら済み'); assert.strictEqual(x.btn, null);
D.months = [{ child: 'B子', status: '11月はレオの利用なし' }];
assert.strictEqual(ST.childSteps(D, { name: 'B子', pattern: 'B' }).skip, '不要');

// レオが管理（A）：他事業所なし→結果票、確定済み→送る→済み
state = 'ready';
D = { costs: { 'A子': cost(30000) }, months: [], results: [], sends: [], offices: [], ocs: [], subs: [], flags: [] };
x = ST.childSteps(D, { name: 'A子', pattern: 'A' });
assert.strictEqual(lab(x), 'done,now,fut,fut'); assert.strictEqual(x.btn.label, '作る');
D.results = [{ child: 'A子', version: 1, is_test: false, provisional: false, leo_total: 30000, lines: [] }];
x = ST.childSteps(D, { name: 'A子', pattern: 'A' });
assert.strictEqual(lab(x), 'done,done,now,fut'); assert.strictEqual(x.btn.label, '送る');
D.costs['A子'] = cost(31000);
assert.strictEqual(ST.childSteps(D, { name: 'A子', pattern: 'A' }).btn.label, '作り直す', 'レオの金額が変わったら作り直す');
D.costs['A子'] = cost(30000, ['11/3 時間なし']);
x = ST.childSteps(D, { name: 'A子', pattern: 'A' });
assert.strictEqual(x.steps[1].state, 'ask', '要確認のあいだは送らせない'); assert.strictEqual(x.btn.label, '欠けを見る');
D.costs['A子'] = cost(30000); state = 'queued';
assert.strictEqual(ST.childSteps(D, { name: 'A子', pattern: 'A' }).btn.label, '送信中');
state = 'sent';
x = ST.childSteps(D, { name: 'A子', pattern: 'A' });
assert.strictEqual(x.done, true, '送り終わったら済み');
D.results[0].provisional = true; state = 'ready';
assert.notStrictEqual(ST.childSteps(D, { name: 'A子', pattern: 'A' }).steps[1].state, 'done', '見込みの版は確定扱いにしない');

// 管理なし・未登録
assert.strictEqual(ST.childSteps({}, { name: 'N子', pattern: 'none' }).skip, '不要');
assert.strictEqual(ST.childSteps({}, { name: 'U子', pattern: 'unknown' }).btn.act.t, 'tanto');

// 集計：済みは数えず、今いる工程に数える
const S = ST.summary([{ group: 'B', steps: [{ state: 'done' }, { state: 'now' }], cur: 1, done: false }, { group: 'B', steps: [1], done: true }, { group: 'A', steps: [{ state: 'ask' }], cur: 0, done: false }]);
assert.deepStrictEqual(S.B.cnt, [0, 1, 0, 0]); assert.strictEqual(S.B.done, 1); assert.strictEqual(S.A.ask[0], true);

// 画面に出さない言葉
const src = fs.readFileSync(path.join(root, 'leo_jogan_steps.js'), 'utf8').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
for (const w of ['一覧表', '反映', 'パターン']) assert.ok(!src.includes(w), w + ' を出さない');
console.log('jogan_steps_check ok');
