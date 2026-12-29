// node tools/seikyu_clerk_test.js — 請求担当フラグの画面出し分け
const assert = require('assert');
const fs = require('fs');
const leo = fs.readFileSync(__dirname + '/../leo.js', 'utf8');
assert.ok(leo.includes("const canManage = () => ROLE === '事務' || ['管理者', '児発管'].includes(DUTY);"));
assert.ok(leo.includes('const canSeikyu = () => canManage() || !!BILLING;'));
assert.ok(leo.includes("const isSeikyuClerk = () => !!BILLING && !canManage() && !IS_CHAIR && ROLE !== '事務';"));
assert.ok(leo.includes("const SEIKYU_PATHS = { leo: ['jogan', 'jogan_list', 'jogan_uke', 'jippi', 'seikyu'], kintoun: ['seikyu', 'jisseki'], chamu: ['billing'] }"));
assert.ok(leo.includes('function seikyuClerkBlocked(id, sub)'));
assert.ok(leo.includes("if (!isSeikyuClerk()) names.add('金斗雲'); names.add('茶夢')"));
assert.ok(leo.includes('leoMyProfileQ(\'duty,office,nicchu,is_chair,extra_offices,full_name,nikki_name,billing\')'));

let ROLE = '職員', DUTY = '事務', BILLING = true, IS_CHAIR = false;
const canManage = () => ROLE === '事務' || ['管理者', '児発管'].includes(DUTY);
const canSeikyu = () => canManage() || !!BILLING;
const isSeikyuClerk = () => !!BILLING && !canManage() && !IS_CHAIR && ROLE !== '事務';
const SEIKYU_PATHS = { leo: ['jogan', 'jogan_list', 'jogan_uke', 'jippi', 'seikyu'], kintoun: ['seikyu', 'jisseki'], chamu: ['billing'] };
function seikyuAllowedTile(o, t) {
  const href = String((t && t[2]) || ''), allow = o && SEIKYU_PATHS[o.id];
  return !!(allow && allow.some(sub => href === '#' + o.id + '/' + sub));
}
function seikyuClerkBlocked(id, sub) {
  if (!isSeikyuClerk()) return false;
  if (id === 'kintoun') return true;
  if (id !== 'chamu') return false;
  const allow = SEIKYU_PATHS[id];
  const s = sub || '';
  if (!s) return false;
  return !allow.includes(s);
}

assert.strictEqual(canManage(), false, 'role職員・duty事務では canManage にならない');
assert.strictEqual(canSeikyu(), true);
assert.strictEqual(isSeikyuClerk(), true);
assert.strictEqual(seikyuClerkBlocked('kintoun', 'seikyu'), true, '金斗雲の請求は請求担当のメニューから外す');
assert.strictEqual(seikyuClerkBlocked('kintoun', 'jisseki'), true);
assert.strictEqual(seikyuClerkBlocked('kintoun', 'ledger'), true, '台帳は不可');
assert.strictEqual(seikyuClerkBlocked('kintoun', 'write'), true, '記録記入は不可');
assert.strictEqual(seikyuClerkBlocked('chamu', 'billing'), false);
assert.strictEqual(seikyuClerkBlocked('chamu', 'journal'), true, '茶夢の日誌は不可');
assert.strictEqual(seikyuClerkBlocked('chamu', 'users'), true);
assert.strictEqual(seikyuClerkBlocked('leo', 'jogan'), false);
assert.strictEqual(seikyuClerkBlocked('leo', 'jogan_uke'), false);
assert.strictEqual(seikyuClerkBlocked('leo', 'jogan_list'), false);
assert.strictEqual(seikyuClerkBlocked('leo', 'seikyu'), false);
assert.strictEqual(seikyuClerkBlocked('leo', 'jippi'), false, 'レオの他画面は所属職員としてルーターでは閉じない（canManage側で閉じる）');
assert.strictEqual(seikyuClerkBlocked('leo', ''), false);
assert.strictEqual(seikyuClerkBlocked('report', ''), false);
assert.ok(seikyuAllowedTile({ id: 'kintoun' }, ['x', '国保連請求（請求CSV）', '#kintoun/seikyu']));
assert.ok(!seikyuAllowedTile({ id: 'kintoun' }, ['x', '台帳', '#kintoun/ledger']));

BILLING = false;
assert.strictEqual(canSeikyu(), false);
assert.strictEqual(isSeikyuClerk(), false);
assert.strictEqual(seikyuClerkBlocked('kintoun', 'ledger'), false);

BILLING = true; ROLE = '事務';
assert.strictEqual(canManage(), true);
assert.strictEqual(isSeikyuClerk(), false, 'role事務は請求担当の狭い制限をかけない');

const sql = fs.readFileSync(__dirname + '/../supabase/seikyu_clerk.sql', 'utf8');
assert.ok(sql.includes('add column if not exists billing'));
assert.ok(sql.includes('can_seikyu()'));
const canDef = sql.split('create or replace function public.leo_jg_staff')[0];
assert.ok(!canDef.includes('can_manage()') && !canDef.includes('can_bill()'), 'can_seikyu 本体に can_manage / can_bill を混ぜない');
assert.ok(sql.includes('kin_visit_seikyu'));
assert.ok(sql.includes('chamu_set_read_seikyu'));
assert.ok(sql.includes('leo_jg_kanri_seikyu'));
assert.ok(!sql.includes('on public.leo_jippi'), '実費請求の表は広げない');
assert.ok(!sql.includes('staff_bank_accounts'));
assert.ok(!sql.includes('staff_my_numbers'));

const index = fs.readFileSync(__dirname + '/../index.html', 'utf8');
assert.ok(index.includes("(t[6] === '児発管' && canManage())"));
assert.ok(index.includes('seikyuClerkBlocked'));
assert.ok(index.includes('isSeikyuClerk()'));
assert.ok(index.includes('seikyu_send.js'));
assert.ok(index.includes("id === 'seikyu' && sub === 'recv'"));
const send = fs.readFileSync(__dirname + '/../seikyu_send.js', 'utf8');
assert.ok(send.includes('function seikyuSendBtnHtml'));
assert.ok(send.includes('async function renderSeikyuRecv'));
assert.ok(send.includes('rpc/seikyu_send_to_chair'));
assert.ok(leo.includes('seikyuSendBtnHtml') && leo.includes("SEIKYU_READY['leo:'"));
const chamu = fs.readFileSync(__dirname + '/../chamu.js', 'utf8');
assert.ok(chamu.includes('function cmSeikyuSendHtml'));
console.log('ok');
