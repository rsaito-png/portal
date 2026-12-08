// 金斗雲 署名バッジ・契約書の署名表示：署名の証拠がなければ ✅ を出さない。
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
global.esc = esc;
const src = fs.readFileSync(path.join(root, 'kin_visit.js'), 'utf8');
vm.runInThisContext(src.split('/* kv-pure */')[1].split('/* /kv-pure */')[0]);
const k = o => kvSignKind(Object.assign({ sign_status: '署名済み' }, o));
assert.strictEqual(kvSignKind({ sign_status: '未署名' }), 'unsigned');
assert.strictEqual(k({ signature_url: 'kin_sign_log:12' }), 'image');
assert.strictEqual(k({ signature_png: 'data:image/png;base64,xx' }), 'image');
assert.strictEqual(k({ signer_kind: '署名困難' }), 'unable');
assert.strictEqual(k({ signature_url: 'https://drive.google.com/file/d/x/view' }), 'legacy');
assert.strictEqual(k({}), 'noevidence');
['unsigned', 'image', 'unable', 'legacy', 'noevidence'].forEach(x => assert(KV_SIGN_LABEL[x].ja && KV_SIGN_LABEL[x].pt));
// 契約書
const c = fs.readFileSync(path.join(root, 'kin_contract.js'), 'utf8');
const st = c.slice(c.indexOf('const kc2Memo'), c.indexOf('async function renderKinContract'));
vm.runInThisContext(st);
const L = o => [Object.assign({ method: '本人', signed_at: '2026-10-26T00:00:00Z', has_sig: true }, o)];
assert(kc2St(L()).includes('✅'));
assert(!kc2St(L({ has_sig: false })).includes('✅'));
const paper = kc2St(L({ method: '紙で署名済み', has_sig: false, signed_on: '2026-09-26', memo: '紙で署名済み https://drive.google.com/file/d/1/view' }));
assert(paper.includes('📄 紙(原本あり)') && paper.includes('href="https://drive.google.com/file/d/1/view"') && !paper.includes('✅'));
assert(kc2St(L({ method: '署名困難', has_sig: false, reason: '手が不自由' })).includes('⚠'));
assert(kc2St([]).includes('未署名'));
assert(kc2St(L({ method: 'あとで署名' })).includes('あとで署名'));
console.log('kin_sign_badge_check OK');
