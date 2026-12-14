// 現場職員が #leo/kata で型表と送迎の配慮（右端の列、leo_child_care）を直す。入力画面（#leo/master）も同じ型表だけ（管理表・配置表・配慮のタブは外した）。
// node tools/leo_kata_edit_test.js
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
  C: { supabaseUrl: 'http://example.test', supabaseKey: 'x' },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  location: { origin: 'http://localhost', pathname: '/', hash: '#leo/kata', search: '?demo=1' },
  navigator: { clipboard: { writeText: async () => {} } },
  document: { getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], body: { classList: { toggle() {}, add() {}, remove() {} } } },
  fetch: async () => { throw new Error('no fetch'); },
  setInterval() { return 0; },
  setTimeout() { return 0; },
  clearTimeout() {},
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
const msg = { textContent: '' };
sandbox.$ = id => (id === 'ms_msg' ? msg : { textContent: '', value: '', style: {} });
vm.createContext(sandbox);
vm.runInContext(read('leo_left.js'), sandbox, { filename: 'leo_left.js' });
vm.runInContext(read('leo.js'), sandbox, { filename: 'leo.js' });

const run = src => vm.runInContext(src, sandbox);
const kata = () => run('LEO_VIEWS.kata()');
const master = () => run('LEO_VIEWS.master()');

(async () => {
  let html = await kata();
  assert.ok(html.includes('<h3>送迎 型表</h3>'), '見出し');
  assert.ok(!html.includes('見るだけ'), '見るだけをやめている');
  assert.ok(html.includes('ポータルに保存した型表が正') || html.includes('ポータルの型表が正'), 'ポータルが正');
  assert.ok(html.includes('onclick="addMasterRow()"'), '行を足せる');
  assert.ok(html.includes('onclick="saveMaster()"'), '保存できる');
  assert.ok(html.includes('data-c="児童名"'), '列名で保存する');
  assert.ok(html.includes('value="児童A"'), '見本の行が出る');
  assert.ok(!html.includes('class="ptabs"'), 'タブは型表だけなのでタブのボタンは出さない');
  assert.ok(html.includes('class="kata-care" data-c="送迎の配慮"'), '送迎の配慮は型表の右端の列');
  assert.ok(/<th data-c="送迎の配慮">送迎の配慮<\/th><\/tr>/.test(html), '送迎の配慮の列は右端');
  assert.ok(!html.includes('個別支援計画 管理表'), '管理表のタブは出さない');
  assert.ok(!html.includes('職員配置表'), '配置表のタブは出さない');
  assert.ok(!html.includes('この画面は児発管'), '現場支援員でも開く');

  run("MASTER_KIND = 'care'");
  html = await kata();
  assert.strictEqual(run('MASTER_KIND'), 'kata', '外した配慮のタブの選択は型表に戻す');
  assert.ok(html.includes('<h3>送迎 型表</h3>'), '配慮のタブは無く型表');
  assert.ok(!html.includes('onclick="saveCare()"'), '別の配慮の保存ボタンは無い');
  assert.ok(html.includes('data-kid="児童B" value="（見本）助手席の後ろ。降車時は母へ直接引き渡し。"'), '見本の配慮が児童Bの行に出る');
  assert.ok(!html.includes('data-kid="児童A" value="（'), '配慮の無い児童は空');

  run("MASTER_KIND = 'keikaku'");
  html = await kata();
  assert.strictEqual(run('MASTER_KIND'), 'kata', '管理表の選択は型表画面に持ち込まない');
  assert.ok(html.includes('onclick="saveMaster()"'));
  assert.ok(!html.includes('個別支援計画'));

  html = await master();
  assert.ok(html.includes('この画面は児発管・管理者・事務だけです。'), '入力画面は児発管側のまま');

  run("DUTY = '児発管'");
  run("MASTER_KIND = 'haichi'");
  html = await master();
  assert.strictEqual(run('MASTER_KIND'), 'kata', '外した配置表の選択は型表に戻す');
  assert.ok(!html.includes('職員配置表'), '配置表のタブは外した');
  run("MASTER_KIND = 'keikaku'");
  html = await master();
  assert.strictEqual(run('MASTER_KIND'), 'kata', '外した管理表の選択は型表に戻す');
  assert.ok(!html.includes('個別支援計画 管理表'), '管理表のタブは外した');
  assert.ok(!html.includes('送迎の配慮（児童ごと）'), '配慮のタブは外した（型表の列にした）');
  assert.ok(!html.includes('class="ptabs"'), '入力画面もタブのボタンは出さない');
  assert.ok(html.includes('class="kata-care"'), '入力画面の型表にも送迎の配慮の列');

  run("MASTER_KIND = 'kata'");
  msg.textContent = '';
  const calls = [];
  sandbox.document.querySelectorAll = sel => {
    if (sel !== 'tr.mrow') return [];
    return [{
      querySelectorAll: s => (String(s).includes('input') ? [
        { dataset: { c: '曜日' }, value: ' 木 ' },
        { dataset: { c: '児童名' }, value: '児童Z' },
        { dataset: { c: '迎え場所' }, value: '' },
      ] : []),
    }];
  };
  sandbox.DEMO = true;
  await run('saveMaster()');
  assert.ok(msg.textContent.includes('見本モードなので保存しません（1行）'), msg.textContent);
  sandbox.sb = async () => { throw new Error('見本で保存先を呼ばない'); };
  await run('saveMaster()');

  sandbox.DEMO = false;
  sandbox.sb = async (p, opt = {}) => {
    calls.push({ path: p, method: opt.method || 'GET', body: opt.body || '' });
    return null;
  };
  msg.textContent = '';
  await run('saveMaster()');
  assert.strictEqual(calls.length, 3);
  assert.ok(calls[0].path.startsWith('leo_master?kind=eq.kata') && calls[0].method === 'DELETE');
  const body = JSON.parse(calls[1].body);
  assert.deepStrictEqual(body, [{ kind: 'kata', row_no: 1, data: { 曜日: '木', 児童名: '児童Z' } }]);
  assert.ok(calls[2].path.includes('rpc/leo_kata_apply') && calls[2].method === 'POST');
  assert.ok(msg.textContent.includes('1行を保存') && msg.textContent.includes('今日以降の予定に反映'));

  await master();
  calls.length = 0;
  sandbox.document.querySelectorAll = sel => (sel === 'tr.mrow' ? [{
    querySelectorAll: () => [{ dataset: { c: '児童名' }, value: '児童A' }],
  }] : []);
  await run('saveMaster()');
  assert.ok(calls[0].path.includes('kind=eq.kata'), '入力画面は型表として保存（管理表のタブは外した）');
  assert.ok(!calls[0].path.includes('kind=eq.keikaku') && !calls[0].path.includes('kind=eq.haichi'), '管理表・配置表には保存しない');

  const sql = read('supabase/leo_kata_staff.sql');
  const plan = read('supabase/leo_plan.sql');
  for (const src of [sql, plan]) {
    assert.ok(src.includes("public.my_office() = 'レオ' and kind = 'kata'"), '型表の書き込みはレオ所属');
    assert.ok(src.includes("public.my_office() = 'レオ' or public.can_manage()"), '配慮の書き込みはレオ所属');
    assert.ok(!/lm_write[\s\S]{0,180}using \(public\.can_manage\(\)\)/.test(src), '型表の書き込みが can_manage だけに戻っていない');
  }
  assert.ok(sql.includes('keikaku') && sql.includes('haichi'));
  assert.ok(plan.includes('create policy lm_read'));

  console.log('leo_kata_edit_test ok');
})().catch(e => { console.error(e); process.exit(1); });
