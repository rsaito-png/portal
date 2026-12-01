// node tools/leo_month_check_test.js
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
  location: { origin: 'http://localhost', pathname: '/', hash: '#leo/check', search: '?demo=1' },
  navigator: { clipboard: { writeText: async () => {} } },
  document: { getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], body: { classList: { toggle() {} }, appendChild() {}, removeChild() {} } },
  fetch: async () => { throw new Error('no fetch'); },
  setInterval() { return 0; },
  setTimeout() { return 0; },
  clearTimeout() {},
  btoa,
  atob,
  URLSearchParams,
  history: { replaceState() {} },
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.$ = () => ({ textContent: '', style: {}, value: '', innerHTML: '' });
vm.createContext(sandbox);
vm.runInContext(read('leo_left.js'), sandbox, { filename: 'leo_left.js' });
vm.runInContext(read('leo_name.js'), sandbox, { filename: 'leo_name.js' });
vm.runInContext(read('gl.js'), sandbox, { filename: 'gl.js' });
vm.runInContext(read('leo.js') + '\nthis.__leo = { leoBuildMonthCheck, leoDemoCheckPack, leoCloseItems };', sandbox, { filename: 'leo.js' });

const { leoBuildMonthCheck, leoDemoCheckPack, leoCloseItems } = sandbox.__leo;
const pack = leoDemoCheckPack('2026-11');
pack.from = '2026-11-01';
pack.to = '2026-11-30';
const res = leoBuildMonthCheck(pack);
const kinds = {};
res.rows.forEach(r => { kinds[r.kind] = (kinds[r.kind] || 0) + 1; });
assert.ok(res.fix >= 4, 'fix count ' + res.fix);
assert.strictEqual(res.rows.find(r => r.kind === 'no_record').sev, '注意');
assert.strictEqual(kinds.no_record, 1);
assert.ok(!res.rows.some(r => r.kind === 'no_record' && (r.child === '児童G' || r.child === '児童H')), '休み・キャンセルは要修正に出さない');
assert.strictEqual(kinds.no_time, 1);
assert.strictEqual(kinds.no_driver, 1);
assert.strictEqual(kinds.no_note, 1);
assert.strictEqual(kinds.dup, 1);
assert.ok(kinds.over_days >= 1);
assert.ok(kinds.unplanned >= 1);
assert.ok(kinds.no_flag >= 1);
assert.ok(kinds.expired >= 1);
assert.ok(res.rows.find(r => r.kind === 'no_record').href.startsWith('#leo/diary?day='));
assert.ok(res.rows.find(r => r.kind === 'no_time').href.startsWith('#leo/nikki?day='));
assert.ok(res.rows.find(r => r.kind === 'no_note').href.includes('#leo/shirushi?'));
const close = leoCloseItems('2026-12-01');
assert.strictEqual(close[0].link, '#leo/check');
assert.ok(close[0].note.includes('自分の実績記録の表'));
assert.ok(close[0].note.includes('月末チェック'));
assert.ok(close[1].note.includes('#leo/jidobetsu'));
assert.ok(close[1].note.includes('コピー'));
assert.strictEqual(close[1].title, '11月分の実績確認を保護者に送る');
assert.strictEqual(close[2].key, 'leo:close:2026-11:jippi');
assert.ok(close[2].note.includes('上限管理が終わってから'));
assert.strictEqual(close.length, 3);
assert.ok(read('index.html').includes('leo.js?v=20261202kakunin1'));
assert.ok(read('config.js').includes("#leo/check"));
console.log('leo_month_check_test ok', { fix: res.fix, warn: res.warn, chair: res.chair, kinds });
