// 今日やることの個別支援計画は、個別支援計画（管理）と同じ進み具合から出す。
// node tools/leo_home_plan_test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const sandbox = {
  DEMO: true,
  console,
  ROLE: '職員',
  DUTY: '児発管',
  C: { supabaseUrl: 'http://example.test', supabaseKey: 'x' },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  location: { origin: 'http://localhost', pathname: '/', hash: '#leo/home', search: '?demo=1&duty=児発管' },
  navigator: { clipboard: { writeText: async () => {} } },
  document: { getElementById: () => null, addEventListener() {}, querySelector: () => null, body: { classList: { toggle() {} }, appendChild() {}, removeChild() {} } },
  fetch: async () => { throw new Error('no fetch'); },
  setInterval() { return 0; },
  setTimeout() { return 0; },
  clearTimeout() {},
  btoa,
  atob,
  URLSearchParams,
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.$ = () => ({ textContent: '', style: {}, value: '', innerHTML: '' });
vm.createContext(sandbox);
vm.runInContext(read('leo_left.js'), sandbox, { filename: 'leo_left.js' });
vm.runInContext(read('gl.js'), sandbox, { filename: 'gl.js' });
vm.runInContext(read('leo.js') + '\nthis.__leo = { LEO_VIEWS, planData, loadLeftIndex, today, planChildStatus, planHomeTodos, planUrgencyLabel, planDocsFromAssess, planDatesFromStart, planKaigiDate, planKaigiHeldDate, planSkeleton, staffMonPeriod, leoYmShift, leoKakuninHomeItems, leoTodoItem, leoCloseWindow, leoCloseItems, setDuty(v) { DUTY = v; } };', sandbox, { filename: 'leo.js' });

const plain = v => JSON.parse(JSON.stringify(v));
const planChildStatus = sandbox.__leo.planChildStatus;
const planHomeTodos = sandbox.__leo.planHomeTodos;
const planUrgencyLabel = sandbox.__leo.planUrgencyLabel;
const leftIndex = vm.runInContext('leftIndex', sandbox);
const tday = '2026-11-02';
const t = new Date(tday + 'T00:00:00+09:00');

function pack(rows, plans, staff, sends) {
  return { rows, plans: plans || [], mon: [], staff: staff || [], sends: sends || [] };
}
const docs = { genan: '原案', honan: '本案', assessment: 'アセス', kaigi: '会議', plan_made: true, genan_consent_at: '2026-10-20T00:00:00+09:00', honan_consent_at: null };

// 本案の同意を送って3日、開始月は過ぎている
{
  const row = { 児童名: '児童E', 現在の期: '2期', 次期開始月: '2026年11月', フォーム回答日: '2026/10/01', _track: { period_to: '2026-10-31' } };
  const D0 = pack([row], [{ id: 9, child: '児童E', term_no: 3, ...docs }], [{ child: '児童E', term: '第3期', text: '見本', submitted_at: '2026-10-02' }],
    [{ kind: 'doui', child: '児童E', term: '第3期', plan_id: 9, doc: '本案', sent_at: '2026-10-30T10:00:00+09:00', via: 'ポータル' }]);
  const s = planChildStatus(row, D0, {}, tday, t);
  assert.strictEqual(s.st, 6);
  assert.strictEqual(s.act, '本案の同意の返事待ち（3日経過）');
  assert.strictEqual(planUrgencyLabel(s.flags), '開始月を過ぎています');
  assert.ok(s.flags.over && s.flags.urgent);
  const todos = plain(planHomeTodos(D0, {}, tday, t));
  assert.strictEqual(todos.length, 1);
  assert.deepStrictEqual(todos[0], [0, '📝', '児童Eさん　本案の同意の返事待ち（3日経過）', '#leo/plan', '開始月を過ぎています']);
}

// 本案まで終わった子は出さない
{
  const row = { 児童名: '児童E', 現在の期: '2期', 次期開始月: '2026年11月', フォーム回答日: '2026/10/01', _track: { period_to: '2026-10-31' } };
  const D0 = pack([row], [{ id: 9, child: '児童E', term_no: 3, ...docs, honan_consent_at: '2026-10-31T00:00:00+09:00' }],
    [{ child: '児童E', term: '第3期', text: '見本', submitted_at: '2026-10-02' }]);
  const s = planChildStatus(row, D0, {}, tday, t);
  assert.strictEqual(s.st, 7);
  assert.strictEqual(s.act, '✅ 本案の同意まで済み。いまやることはありません');
  assert.deepStrictEqual(plain(planHomeTodos(D0, {}, tday, t)), []);
}

// 退所した子は出さない（left_on の翌日以降）
{
  const row = { 児童名: '児童E', 現在の期: '2期', 次期開始月: '2026年11月', フォーム回答日: '', _track: { period_to: '2026-10-31' } };
  const D0 = pack([row]);
  const LEFT = leftIndex([{ name: '児童E', left_on: '2026-10-31' }]);
  const s = planChildStatus(row, D0, LEFT, tday, t);
  assert.strictEqual(s.gone, true);
  assert.ok(s.act.startsWith('退所（'));
  assert.deepStrictEqual(plain(planHomeTodos(D0, LEFT, tday, t)), []);
}

// 次の計画が退所日よりあとに始まる子は出さない
{
  const row = { 児童名: '児童E', 現在の期: '2期', 次期開始月: '2026年11月', フォーム回答日: '2026/10/01', _track: { period_to: '2026-09-30' } };
  const D0 = pack([row]);
  const LEFT = leftIndex([{ name: '児童E', left_on: '2026-10-15' }]);
  const day = '2026-10-01', now = new Date(day + 'T00:00:00+09:00');
  const s = planChildStatus(row, D0, LEFT, day, now);
  assert.strictEqual(s.gone, false);
  assert.strictEqual(s.leavingBeforeNext, true);
  assert.deepStrictEqual(plain(planHomeTodos(D0, LEFT, day, now)), []);
}

// いま急ぎではない子（開始が先で、回答も返事待ちもない）は出さない
{
  const row = { 児童名: '児童F', 現在の期: '1期', 次期開始月: '2027年4月', フォーム回答日: '', _track: { period_to: '2027-03-31' } };
  const D0 = pack([row]);
  const s = planChildStatus(row, D0, {}, tday, t);
  assert.strictEqual(s.st, 0);
  assert.strictEqual(s.flags.urgent, false);
  assert.deepStrictEqual(plain(planHomeTodos(D0, {}, tday, t)), []);
}

// 今の計画期間だけ過ぎている子は、開始月より先でも先頭（赤）
{
  const row = { 児童名: '児童G', 現在の期: '1期', 次期開始月: '2027年1月', フォーム回答日: '', _track: { period_to: '2026-06-30' } };
  const D0 = pack([row]);
  const s = planChildStatus(row, D0, {}, tday, t);
  assert.strictEqual(s.act, '保護者アンケートのリンクを送る');
  assert.strictEqual(s.flags.startPast, false);
  assert.strictEqual(planUrgencyLabel(s.flags), '今の計画期間を過ぎています');
  const todos = planHomeTodos(D0, {}, tday, t);
  assert.strictEqual(todos[0][0], 0);
  assert.strictEqual(todos[0][4], '今の計画期間を過ぎています');
}

// 開始月を過ぎているものが、過ぎていない急ぎより先
{
  const over = { 児童名: '児童E', 現在の期: '2期', 次期開始月: '2026年11月', フォーム回答日: '2026/10/01', _track: { period_to: '2026-10-31' } };
  const soon = { 児童名: '児童H', 現在の期: '1期', 次期開始月: '2027年4月', フォーム回答日: '2026/10/01', _track: { period_to: '2027-03-31' } };
  const D0 = pack([soon, over], [{ id: 9, child: '児童E', term_no: 3, ...docs }],
    [{ child: '児童E', term: '第3期', text: '見本', submitted_at: '2026-10-02' }, { child: '児童H', term: '第2期', text: '見本', submitted_at: '2026-10-02' }],
    [{ kind: 'doui', child: '児童E', plan_id: 9, doc: '本案', sent_at: '2026-10-30T10:00:00+09:00', via: 'ポータル' }]);
  const todos = planHomeTodos(D0, {}, tday, t);
  todos.sort((a, b) => a[0] - b[0]);
  assert.ok(todos[0][2].includes('児童Eさん　本案の同意の返事待ち（3日経過）'));
  assert.strictEqual(todos[0][4], '開始月を過ぎています');
  assert.ok(todos[1][2].startsWith('児童Hさん　'));
  assert.ok(todos[0][0] < todos[1][0]);
  assert.strictEqual(todos[1][3], '#leo/plan');
}

// 担当者会議の文面は管理画面と同じ
{
  const row = { 児童名: '児童E', 現在の期: '2期', 次期開始月: '2027年4月', フォーム回答日: '2026/10/01', _track: { period_to: '2027-03-31' } };
  const D0 = pack([row], [{ id: 3, child: '児童E', term_no: 3, ...docs }], [{ child: '児童E', term: '第3期', text: '見本', submitted_at: '2026-10-02' }]);
  const s = planChildStatus(row, D0, {}, tday, t);
  assert.strictEqual(s.st, 5);
  assert.match(s.act, /^担当者会議を行う（.+）。終わったら本案を送る$/);
  const todos = planHomeTodos(D0, {}, tday, t);
  assert.strictEqual(todos[0][2], '児童Eさん　' + s.act);
  assert.strictEqual(todos[0][0], 1);
}


// 会議の予定日（自動計算）より前でも、担当者会議を済ませて本案を送っていれば「本案の同意の返事待ち」
{
  const row = { 児童名: '西山 琴', 現在の期: '3期', 次期開始月: '2027年1月', フォーム回答日: '2026/12/01', 本案署名: '未', _track: { term_no: 3, period_from: '2026-07-01', period_to: '2026-12-31', next_start: '2027-01-01' } };
  const day = '2026-12-18', now = new Date(day + 'T00:00:00+09:00');
  const plan = { id: 40, child: '西山 琴', term_no: 4, ...docs, genan_consent_at: '2026-12-15T00:00:00+09:00' };
  const staff = [{ child: '西山 琴', term: '第4期', text: '見本', submitted_at: '2026-12-02' }];
  const before = planChildStatus(row, pack([row], [plan], staff), {}, day, now);
  assert.ok(now < before.d.kaigi, '会議の予定日より前');
  assert.strictEqual(before.st, 5);
  assert.match(before.act, /^担当者会議を行う（.+）。終わったら本案を送る$/);
  const D0 = pack([row], [plan], staff,
    [{ kind: 'doui', child: '西山 琴', term: '第4期', plan_id: 40, doc: '本案', sent_at: '2026-12-18T09:00:00+09:00', via: 'ポータル' }]);
  const s = planChildStatus(row, D0, {}, day, now);
  assert.strictEqual(s.honanSent, true);
  assert.strictEqual(s.done[5], true);
  assert.strictEqual(s.st, 6);
  assert.strictEqual(s.act, '本案の同意の返事待ち（0日経過）');
}

// 会議録の本文の開催日を直していれば、自動計算の会議日（12/30）や kaigi_on よりそちらを優先する
{
  const row = { 児童名: '西山 琴', 現在の期: '3期', 次期開始月: '2027年1月', フォーム回答日: '2026/12/01', 本案署名: '未', _track: { term_no: 3, period_from: '2026-07-01', period_to: '2026-12-31', next_start: '2027-01-01' } };
  const plan = { id: 40, child: '西山 琴', term_no: 4, ...docs, genan_consent_at: '2026-12-15T00:00:00+09:00', kaigi_on: '2026-12-30',
    kaigi: '#T 個別支援計画策定に係る担当者会議録\n#R 開催日：令和8年12月17日\n#R 場所：レオ' };
  const staff = [{ child: '西山 琴', term: '第4期', text: '見本', submitted_at: '2026-12-02' }];
  const at = day => { const now = new Date(day + 'T00:00:00+09:00'); return [now, planChildStatus(row, pack([row], [plan], staff), {}, day, now)]; };
  const [now18, s18] = at('2026-12-18');
  assert.ok(now18 < s18.d.kaigi, '自動計算の会議日（12/30）より前');
  assert.strictEqual(s18.st, 6);
  assert.strictEqual(s18.act, '本案を保護者に送る');
  const [, s16] = at('2026-12-16');
  assert.strictEqual(s16.st, 5);
  assert.strictEqual(s16.act, '担当者会議を行う（12/17（木））。終わったら本案を送る');
  // 本文に開催日がなければ kaigi_on、それもなければ自動計算
  const held = sandbox.__leo.planKaigiDate;
  const d = s18.d;
  assert.strictEqual(held({ kaigi: '会議', kaigi_on: '2026-12-17' }, d).getTime(), new Date('2026-12-17T00:00:00+09:00').getTime());
  assert.strictEqual(held({ kaigi: '会議', kaigi_on: null }, d).getTime(), d.kaigi.getTime());
  const parse = sandbox.__leo.planKaigiHeldDate;
  assert.strictEqual(parse('開催日: 令和８年１２月１７日').getTime(), new Date('2026-12-17T00:00:00+09:00').getTime());
  assert.strictEqual(parse('開催日：2026/12/17').getTime(), new Date('2026-12-17T00:00:00+09:00').getTime());
  assert.strictEqual(parse('開催日：2026-12-17').getTime(), new Date('2026-12-17T00:00:00+09:00').getTime());
}

// 初回（term 0）：本案の同意まで済みなら、アンケートの依頼は出さない
{
  const row = { 児童名: '平山 悠翔', 現在の期: '0期', 次期開始月: '2026年11月', フォーム回答日: '', 本案署名: '済', _track: { term_no: 0, next_start: '2026-11-12', honan_consent_at: '2026-11-17T03:18:51.803922+00:00' } };
  const D0 = pack([row], [{ id: 31, child: '平山 悠翔', term_no: 1, assessment: 'ア', genan: '原', kaigi: '会', honan: '本', plan_made: true, genan_consent_at: '2026-11-16T08:19:50+00:00', honan_consent_at: '2026-11-17T03:18:51+00:00' }]);
  const s = planChildStatus(row, D0, {}, tday, t);
  assert.strictEqual(s.firstPlan, true);
  assert.strictEqual(s.st, 7);
  assert.ok(s.act.startsWith('✅'));
  assert.deepStrictEqual(plain(planHomeTodos(D0, {}, tday, t)), []);
}

// 初回（term 0）：アセスメントはあるが計画がまだ。アンケートは出さない
{
  const row = { 児童名: '児童Z', 現在の期: '0期', 次期開始月: '2026年11月', フォーム回答日: '', 本案署名: '未', _track: { term_no: 0, next_start: '2026-11-12', period_to: null } };
  const D0 = pack([row]);
  D0.assess = [{ child: '児童Z', at: '2026-11-01T00:00:00+09:00' }];
  const s = planChildStatus(row, D0, {}, tday, t);
  assert.strictEqual(s.firstPlan, true);
  assert.notStrictEqual(s.act, '保護者アンケートのリンクを送る');
  assert.strictEqual(s.act, 'アセスメントから計画書を作る');
  assert.strictEqual(s.st, 2);
  const todos = plain(planHomeTodos(D0, {}, tday, t));
  assert.strictEqual(todos.length, 1);
  assert.ok(todos[0][2].includes('アセスメントから計画書を作る'));
  assert.ok(!todos[0][2].includes('保護者アンケート'));
}

// 初回：アセスメントも計画もない。アンケートではなくアセスメントのリンク
{
  const row = { 児童名: '児童Y', 現在の期: '0期', 次期開始月: '2026年11月', フォーム回答日: '', 本案署名: '未', _track: { term_no: 0, next_start: '2026-11-12' } };
  const D0 = pack([row]);
  const s = planChildStatus(row, D0, {}, tday, t);
  assert.strictEqual(s.act, 'アセスメントのリンクを送る');
  assert.ok(!plain(planHomeTodos(D0, {}, tday, t))[0][2].includes('保護者アンケート'));
}

// 本案を送ったあとは、アンケート未回答でもアンケート依頼を出さない
{
  const row = { 児童名: '児童X', 現在の期: '2期', 次期開始月: '2026年11月', フォーム回答日: '', 本案署名: '未', _track: { term_no: 2, period_to: '2026-10-31', next_start: '2026-11-01' } };
  const D0 = pack([row], [{ id: 9, child: '児童X', term_no: 3, ...docs }], [],
    [{ kind: 'doui', child: '児童X', term: '第3期', plan_id: 9, doc: '本案', sent_at: '2026-10-30T10:00:00+09:00', via: 'ポータル' }]);
  const s = planChildStatus(row, D0, {}, tday, t);
  assert.ok(s.st >= 6);
  assert.ok(s.act.includes('本案の同意'));
  assert.ok(!s.act.includes('保護者アンケート'));
}

// 見直し（第4期）は、更新月の1か月前より前ならアンケートを出さない
{
  const row = { 児童名: '西山 琴', 現在の期: '3期', 次期開始月: '2027年1月', フォーム回答日: '', 本案署名: '未', _track: { term_no: 3, period_from: '2026-07-01', period_to: '2026-12-31', next_start: '2027-01-01' } };
  const day = '2026-11-18', now = new Date(day + 'T00:00:00+09:00');
  const D0 = pack([row]);
  const s = planChildStatus(row, D0, {}, day, now);
  assert.strictEqual(s.firstPlan, false);
  assert.strictEqual(s.st, 0);
  assert.strictEqual(s.act, '保護者アンケートのリンクを送る');
  assert.strictEqual(s.flags.urgent, false);
  assert.deepStrictEqual(plain(planHomeTodos(D0, {}, day, now)), []);
}

// アセスメントから計画書の本文が埋まる
{
  const d = sandbox.__leo.planDatesFromStart('2026-11-12');
  const docs = sandbox.__leo.planDocsFromAssess('平山 悠翔', 1, d, {
    wish_life: 'ひとりでトイレに行く', wish_habit: '服を自分で着る', wish_motor: '外で体を動かす',
    wish_cog: '落ち着いて遊ぶ', wish_lang: '気持ちを言葉で伝える', wish_human: '友だちと遊ぶ',
    personality: '明るい', birth: '2018-04-29'
  });
  assert.ok(docs.genan.includes('ひとりでトイレに行く'));
  assert.ok(docs.honan.includes('気持ちを言葉で伝える'));
  assert.ok(docs.assessment.includes('2018-04-29'));
  assert.ok(docs.kaigi.includes('アセスメント'));
}

// 職員モニタリングの期間：カードの期が始まっていれば次期開始日から今日。まだなら今の計画期間。月の1日に丸めない。
{
  const staffMonPeriod = sandbox.__leo.staffMonPeriod;
  const late = { 児童名: '児童M', 現在の期: '3期', 現在の計画期間: '2026年1月〜2026年7月', _track: { term_no: 3, period_from: '2026-01-27', period_to: '2026-07-26', next_start: '2026-07-27' } };
  assert.deepStrictEqual(plain(staffMonPeriod(late, '2026-12-04')), { from: '2026-07-27', to: '2026-12-04' });
  const early = { 児童名: '児童N', 現在の期: '3期', 現在の計画期間: '2026年7月〜2026年12月', _track: { term_no: 3, period_from: '2026-07-01', period_to: '2026-12-31', next_start: '2027-01-01' } };
  assert.deepStrictEqual(plain(staffMonPeriod(early, '2026-11-18')), { from: '2026-07-01', to: '2026-11-18' });
  const gap = { 児童名: '児童O', 現在の期: '1期', 現在の計画期間: '2026年1月〜2026年6月', _track: { term_no: 1, period_from: '2026-01-15', period_to: '2026-06-30', next_start: '2026-08-01' } };
  assert.deepStrictEqual(plain(staffMonPeriod(gap, '2026-07-10')), { from: '2026-01-15', to: '2026-06-30' });
}

// カードの開始日は、次期開始月の1日ではなく管理表の次期開始日
{
  const row = { 児童名: '児童P', 現在の期: '3期', 次期開始月: '2026年7月', フォーム回答日: '2026/06/01', 本案署名: '未', _track: { term_no: 3, period_from: '2026-01-27', period_to: '2026-07-26', next_start: '2026-07-27' } };
  const day = '2026-12-04', now = new Date(day + 'T00:00:00+09:00');
  const s = planChildStatus(row, pack([row]), {}, day, now);
  assert.strictEqual(s.term, '第4期');
  assert.strictEqual(s.d.start.getFullYear(), 2026);
  assert.strictEqual(s.d.start.getMonth(), 6);
  assert.strictEqual(s.d.start.getDate(), 27);
}

// 見本データでも、管理画面の次の行動と今日やることが一致する。退所の児童B・児童Dは出さない。
(async () => {
  const day = sandbox.__leo.today();
  const now = new Date(day + 'T00:00:00+09:00');
  const D0 = await sandbox.__leo.planData();
  const LEFT = await sandbox.__leo.loadLeftIndex();
  const todos = planHomeTodos(D0, LEFT, day, now);
  const names = todos.map(x => x[2]);
  assert.ok(todos.every(x => x[3] === '#leo/plan'));
  assert.ok(todos.filter(x => x[4] === '開始月を過ぎています' || x[4] === '今の計画期間を過ぎています').every(x => x[0] === 0));
  assert.ok(!names.some(x => x.includes('児童B')), '退所の児童B');
  assert.ok(!names.some(x => x.includes('児童D')), '退所の児童D');
  for (const r of D0.rows) {
    const s = planChildStatus(r, D0, LEFT, day, now);
    const hit = todos.find(x => x[2].startsWith(s.name + 'さん'));
    if (s.gone || s.leavingBeforeNext || s.st >= 7 || !s.flags.urgent) assert.strictEqual(hit, undefined, s.name);
    else {
      assert.ok(hit, s.name);
      assert.strictEqual(hit[2], s.name + 'さん　' + s.act);
      assert.strictEqual(hit[4], planUrgencyLabel(s.flags) || '個別支援計画（管理）');
    }
  }
  if (day === '2026-11-02') {
    assert.ok(names.some(x => x === '児童Aさん　保護者アンケートのリンクを送る'), names.join(' / '));
    assert.ok(names.some(x => x === '児童Cさん　職員モニタリングを作る'), names.join(' / '));
  }
  sandbox.__leo.setDuty('児発管');
  const home = await sandbox.__leo.LEO_VIEWS.home();
  const plan = await sandbox.__leo.LEO_VIEWS.plan();
  for (const item of todos) {
    assert.ok(home.includes(item[2]), item[2]);
    assert.ok(plan.includes(item[2].split('　')[1]), item[2]);
  }
  assert.ok(home.includes('href="#leo/plan"'));
  assert.ok(!home.includes('#leo/keikaku'));
  assert.ok(!home.includes('さんの計画の更新'));
  assert.ok(home.includes('ヒヤリハットの確認'));
  assert.ok(home.includes('#leo/hiyari'));
  assert.ok(home.includes('保護者の実績確認がまだ 1家庭（見本）'));
  assert.ok(home.includes('#leo/kakunin'));
  assert.ok(home.includes('前月の締め（日誌と実績・実費・保護者の実績確認）は中村友香さんへ'));
  assert.ok(!home.includes('事務（宮本）'));
  assert.ok(home.includes('日誌の直しが反映できなかったもの'));
  assert.ok(home.includes('#leo/edits'));
  const overdue = todos.find(x => x[0] === 0);
  if (overdue) {
    const homePos = home.indexOf(overdue[2]);
    const hyPos = home.indexOf('ヒヤリハットの確認');
    assert.ok(homePos >= 0 && homePos < hyPos, '期限を過ぎた計画がヒヤリハットより先');
  }
  assert.ok(plan.includes('height:8px'));
  const bAt = plan.indexOf('<b>児童B</b>');
  const bSlice = plan.slice(bAt, plan.indexOf('くわしく見る', bAt));
  assert.ok(bSlice.includes('退所（'), '退所のカードは退所の文');
  assert.ok(!bSlice.includes('<button'), '退所のカードの表にはボタンを出さない');
  assert.ok(read('leo.js').includes('async keikaku()'));
  assert.ok(read('leo.js').includes("sheetRows('keikaku')"));
  const homeFn = read('leo.js').slice(read('leo.js').indexOf('LEO_VIEWS.home = async function'), read('leo.js').indexOf('async function leoRecordDay'));
  assert.ok(!homeFn.includes("sheetRows('keikaku')"));
  assert.ok(!homeFn.includes('#leo/keikaku'));
  assert.ok(homeFn.includes('planHomeTodos'));
  assert.ok(read('index.html').includes('leo.js?v=20261218honan2'));
  const { leoYmShift, leoKakuninHomeItems, leoTodoItem } = sandbox.__leo;
  assert.strictEqual(leoYmShift('2026-11', -1), '2026-10');
  assert.strictEqual(leoYmShift('2026-01', -1), '2025-12');
  const prevItems = leoKakuninHomeItems('2026-11-24', {
    '2026-10': { links: [{ token: 'a' }, { token: 'b' }, { token: 'c' }], confs: [{ token: 'a' }] },
    '2026-11': { links: [], confs: [] }
  }, false);
  assert.strictEqual(prevItems.length, 1);
  assert.strictEqual(prevItems[0][2], '保護者の実績確認がまだ 2家庭（2026年10月分）');
  assert.strictEqual(leoTodoItem(prevItems[0]).key, 'leo:close:2026-10:kakunin');
  const both = leoKakuninHomeItems('2026-11-24', {
    '2026-10': { links: [{ token: 'a' }], confs: [] },
    '2026-11': { links: [{ token: 'b' }, { token: 'c' }], confs: [{ token: 'b' }] }
  }, false);
  assert.strictEqual(both.length, 1);
  assert.strictEqual(both[0][2], '保護者の実績確認がまだ 1家庭（2026年10月分）');
  assert.strictEqual(leoTodoItem(both[0]).key, 'leo:close:2026-10:kakunin');
  const decEarly = leoKakuninHomeItems('2026-12-02', {
    '2026-11': { links: [{ token: 'a' }], confs: [] },
    '2026-12': { links: [{ token: 'b' }, { token: 'c' }], confs: [] }
  }, false);
  assert.strictEqual(decEarly.length, 0);
  const afterWindow = leoKakuninHomeItems('2026-12-11', {
    '2026-11': { links: [{ token: 'a' }, { token: 'b' }], confs: [{ token: 'a' }] },
    '2026-12': { links: [{ token: 'c' }], confs: [] }
  }, false);
  assert.strictEqual(afterWindow.length, 1);
  assert.strictEqual(afterWindow[0][2], '保護者の実績確認がまだ 1家庭（2026年11月分）');
  assert.strictEqual(leoTodoItem(afterWindow[0]).key, 'leo:close:2026-11:kakunin');
  const { leoCloseWindow, leoCloseItems } = sandbox.__leo;
  assert.strictEqual(leoCloseWindow('2026-12-01'), true);
  assert.strictEqual(leoCloseWindow('2026-12-10'), true);
  assert.strictEqual(leoCloseWindow('2026-12-11'), false);
  assert.strictEqual(leoCloseWindow('2026-11-01'), false); // 日曜なので最初の平日（2日）より前
  assert.strictEqual(leoCloseWindow('2026-11-02'), true);
  const decClose = leoCloseItems('2026-12-01');
  assert.strictEqual(decClose.length, 3);
  assert.strictEqual(decClose[0].key, 'leo:close:2026-11:nikki');
  assert.strictEqual(decClose[0].link, '#leo/check');
  assert.strictEqual(decClose[0].title, '11月分の実績に漏れがないか確かめる');
  assert.strictEqual(decClose[0].due, '2026-12-03');
  assert.strictEqual(decClose[1].key, 'leo:close:2026-11:kakunin');
  assert.strictEqual(decClose[1].due, '2026-12-05');
  assert.strictEqual(decClose[1].title, '11月分の実績確認を保護者に送る');
  assert.ok(decClose[1].note.includes('実績確認の文') && decClose[1].note.includes('公式LINEを開く'));
  assert.ok(!decClose[1].note.includes('支払いリンク'));
  assert.strictEqual(decClose[2].key, 'leo:close:2026-11:jippi');
  assert.strictEqual(decClose[2].link, '#leo/jippi');
  assert.strictEqual(decClose[2].due, '2026-12-10');
  assert.strictEqual(decClose[2].title, '11月分の実費を請求する（Squareのリンクと公式LINE）');
  assert.ok(decClose[2].note.includes('上限管理が終わってから'));
  assert.ok(!leoCloseItems('2026-12-11').length);

  assert.strictEqual(leoKakuninHomeItems('2026-11-24', { '2026-10': { links: [], confs: [] }, '2026-11': { links: [], confs: [] } }, false).length, 0);
  const sql = read('supabase/staff_todo_banto.sql');
  assert.ok(sql.includes("p.active and p.is_chair"));
  assert.ok(sql.includes('rsaito@psr-seishinkai.org'));
  assert.ok(!sql.includes("like '宮本%'"));

  console.log('leo_home_plan_test ok');
})().catch(e => { console.error(e); process.exit(1); });
