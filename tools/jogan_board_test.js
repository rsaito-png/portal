// node tools/jogan_board_test.js — 上限管理一覧の進捗表示と送信ボタン差し込み口
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync(__dirname + '/../leo_jg_kanri.js', 'utf8');
const ctx = { today: () => '2026-12-04', encodeURIComponent, String, Math, Number, Object, Date, console };
ctx.globalThis = ctx;
vm.runInNewContext(src, ctx);
const api = ctx.LEO_JG_KANRI;
assert.ok(api && api.progressState && api.progressBannerHtml && api.sendSlotId);

assert.strictEqual(api.progressState({ pattern: 'none', name: 'A' }, {}, {}, [], '2026-11').label, '手続き不要');
assert.strictEqual(api.progressState({ pattern: 'unknown', name: 'A' }, {}, {}, [], '2026-11').label, '要確認');
assert.strictEqual(api.progressState({ pattern: 'B', name: 'B子' }, {}, {}, [], '2026-11').label, '金額未入力');
assert.strictEqual(api.progressState({ pattern: 'B', name: 'B子' }, {}, { 'B子': { total_yen: 1000 } }, [], '2026-11').label, '金額入力済み');
assert.strictEqual(api.progressState({ pattern: 'B', name: 'B子', month: { status: '一覧表作成済（結果票は先方待ち）' } }, {}, {}, [], '2026-11').label, '金額入力済み');
assert.strictEqual(api.progressState({ pattern: 'B', name: 'B子', month: { status: '結果票受領（管理結果【2】）', result_kind: 2 } }, {}, {}, [], '2026-11').label, '結果票受領');
assert.strictEqual(api.progressState({ pattern: 'B', name: 'B子', month: { status: '11月はレオの利用なし' } }, {}, {}, [], '2026-11').done, null);

assert.strictEqual(api.progressState({ pattern: 'A', name: 'A子' }, { offices: [], ocs: [], subs: [], flags: [], results: [] }, {}, [], '2026-11').label, '未着手');

const ukeGot = {
  offices: [{ id: 1, name: '先方', is_test: false }],
  ocs: [{ id: 10, office_id: 1, child: 'A子', active: true }],
  subs: [{ office_id: 1, leo_jg_sub_row: [{ oc_id: 10, child: 'A子', total_yen: 2000 }] }],
  flags: [],
  results: []
};
assert.strictEqual(api.progressState({ pattern: 'A', name: 'A子' }, ukeGot, {}, [], '2026-11').label, '受領（結果票待ち）');
const ukeReady = { ...ukeGot, results: [{ child: 'A子', version: 1, result_kind: 1 }] };
assert.strictEqual(api.progressState({ pattern: 'A', name: 'A子' }, ukeReady, {}, [], '2026-11').label, '確定（国保連へ出せる）');

const rows = api.attachProgress([
  { name: 'A子', pattern: 'A' },
  { name: 'B子', pattern: 'B' },
  { name: 'C子', pattern: 'none' }
], ukeReady, { 'B子': { total_yen: 1 } }, [], '2026-11');
const html = api.progressBannerHtml('2026-11', rows);
assert.ok(html.includes('id="jg_progress"'));
assert.ok(html.includes('id="jg_month_actions"'));
assert.ok(html.includes('data-ym="2026-11"'));
assert.ok(html.includes('全体 2件中 2件完了'));
assert.ok(html.includes('2026年12月6日'));
assert.ok(html.includes('2026年12月10日'));
assert.ok(api.sendSlotId('山田 太郎').startsWith('jg_send_'));

const file = fs.readFileSync(__dirname + '/../leo_jg_kanri.js', 'utf8');
assert.ok(file.includes('class="jg-send-slot"'));
assert.ok(file.includes('jgOnListRendered'));
assert.ok(!file.includes('leoJoganSend.open'), '送信ボタン本体は上限管理Bot側（leo_jogan_send.js）。こちらでは作らない');
console.log('ok');
