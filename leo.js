// レオの実データ画面（データは Supabase。ログイン職員でレオ所属の人だけ読める＝RLS）
// 見本モードでは下の DEMO_DATA（架空の児童A〜D）だけを使う
const DEMO_DATA = {
  me: '職員X',
  nikki: [
    { row_no: 9,  kind: '利用', child: '児童A', service: '放デイ', pick_driver: '職員X', pick_place: '〇〇小学校', pick_time: '14:30', pick_car: '1号車', start_time: '14:45', end_time: '17:00', drop_driver: '職員Y', drop_place: '自宅', drop_time: '17:15', drop_car: '2号車', meal: '', snack: 'あり', activity: '（見本）公園で鬼ごっこ。友だちに順番をゆずれた。おやつは完食。' },
    { row_no: 10, kind: '利用', child: '児童B', service: '放デイ', pick_driver: '職員Y', pick_place: '△△小学校', pick_time: '14:40', pick_car: '2号車', start_time: '15:00', end_time: '17:30', drop_driver: '職員X', drop_place: '〇〇園', drop_time: '17:40', drop_car: '1号車', meal: '', snack: 'あり' },
    { row_no: 11, kind: '利用', child: '児童C', service: '児発', pick_driver: '送迎なし', pick_place: '', pick_time: '', pick_car: '', start_time: '10:00', end_time: '13:00', drop_driver: '送迎なし', drop_place: '', drop_time: '', drop_car: '', meal: 'あり', snack: '' },
    { row_no: 20, kind: '欠席', child: '児童D' },
  ],
  jisseki: [
    { day: '(今日)', child: '児童A', status: '未送付', start_time: '14:45', end_time: '17:00', source: '日誌' },
    { day: '(今日)', child: '児童B', status: '未送付', start_time: '15:00', end_time: '17:30', source: '日誌' },
    { day: '(昨日)', child: '児童C', status: '送付済み', start_time: '10:00', end_time: '13:00', source: '日誌' },
  ],
  kata: [
    // 列の並びと長さは本番の型表に合わせた見本（児童名は架空）。短い入力幅だと「毎週」「下野小学校」が切れる
    { 曜日: '月', 児童名: '児童A', 利用週: '毎週', 迎え順: '1', 送り順: '1', 利用終了: '17:00', 利用開始: '14:45', 迎え場所: '下野小学校', 迎え担当: '職員X', 迎え開始: '14:30', 送り担当: '職員Y', 送り終了: '17:15', 保護者送迎: '', '送り場所（空欄なら自宅）': '自宅', '学校お迎え時刻（基準）※空欄なら迎え開始': '14:25' },
    { 曜日: '月', 児童名: '児童B', 利用週: '毎週', 迎え順: '2', 送り順: '2', 利用終了: '17:30', 利用開始: '15:00', 迎え場所: '西日野にじ学園', 迎え担当: '職員Y', 迎え開始: '14:40', 送り担当: '職員X', 送り終了: '17:40', 保護者送迎: '', '送り場所（空欄なら自宅）': '〇〇園', '学校お迎え時刻（基準）※空欄なら迎え開始': '14:35' },
    { 曜日: '火', 児童名: '児童C', 利用週: '毎週', 迎え順: '', 送り順: '', 利用終了: '13:00', 利用開始: '10:00', 迎え場所: '', 迎え担当: '', 迎え開始: '', 送り担当: '', 送り終了: '', 保護者送迎: '○', '送り場所（空欄なら自宅）': '', '学校お迎え時刻（基準）※空欄なら迎え開始': '' },
  ],
  keikaku: [
    { 児童名: '児童A', 現在の期: '2期', 現在の計画期間: '2026年5月〜2026年10月', 次期開始月: '2026年11月', フォーム送付目安日: '2026/10/15', 計画書作成: '未', 原案署名: '未', 本案署名: '未' },
    { 児童名: '児童B', 現在の期: '1期', 現在の計画期間: '2026年3月〜2026年8月', 次期開始月: '2026年9月', フォーム送付目安日: '至急', 計画書作成: '済', 原案署名: '済', 本案署名: '未' },
    { 児童名: '児童C', 現在の期: '3期', 現在の計画期間: '2026年10月〜2027年3月', 次期開始月: '2027年4月', フォーム送付目安日: '2027/03/15', 計画書作成: '済', 原案署名: '済', 本案署名: '済' },
  ],
  edits: [
    { day: '(今日)', row_key: '9', field: 'pick_time', old_value: '14:30', new_value: '14:40', who: '職員X', edited_at: '(今日 15:02)', status: '未反映' },
    { day: '(今日)', row_key: '10', field: 'drop_place', old_value: '自宅', new_value: '〇〇園', who: '職員Y', edited_at: '(今日 16:20)', status: '衝突', apply_note: 'シートの値が変わっていました（今の値: △△）' },
    { day: '(昨日)', row_key: '11', field: 'end_time', old_value: '13:00', new_value: '13:30', who: '職員X', edited_at: '(昨日 13:40)', status: '反映済' },
  ],
};
// 日誌で「直せる」項目。直すと1分ほどで Google の日誌に反映（box の apply_edits.py）
// activity＝日誌の活動記録（LINEから入る児童の様子）。食事提供と総合日誌はポータルの別表（leo_meal_record / leo_day_log）。シートの食事・おやつ列と国保連には写さない
const DRIVER_PICK = { pick_driver: 1, drop_driver: 1 };
const NIKKI_FIELDS = [['activity','活動記録（児童の様子）'],['pick_place','迎え場所'],['pick_time','迎え時刻'],['pick_driver','迎え運転手'],['start_time','開始'],['end_time','終了'],
  ['drop_place','送り場所'],['drop_time','送り時刻'],['drop_driver','送り運転手']];
// 今日の日誌の入力カードだけ、送迎と開始・終了を行にまとめる（中身と保存は1欄ずつ）
const NIKKI_RIDE_ROWS = [
  ['pick_place', 'pick_time', 'pick_driver'],
  ['start_time', 'end_time'],
  ['drop_place', 'drop_time', 'drop_driver'],
];

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' });
const planText = b => esc(String(b || '').split('\n').filter(l => !/^【(利用者名|作成者)】/.test(l)).join('\n')).replace(/^(【[^】\n]*】|\d\.[^\n]*)/gm, '<b>$1</b>');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ログインの有効期限（約1時間）が切れたら、保存してある更新用の鍵で自動更新する
async function refreshSess() {
  const s = JSON.parse(localStorage.getItem('sess') || '{}'); if (!s.refresh) return false;
  try { const r = await fetch(C.supabaseUrl + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: C.supabaseKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: s.refresh }) });
    if (!r.ok) return false; const j = await r.json();
    localStorage.setItem('sess', JSON.stringify({ ...s, token: j.access_token, refresh: j.refresh_token || s.refresh, exp: Date.now() + j.expires_in * 1000 })); return true; } catch (e) { return false; }
}
async function sb(path, opt = {}, retried) {
  let s = JSON.parse(localStorage.getItem('sess') || '{}');
  if (!DEMO && s.exp && s.exp < Date.now() + 30000 && !retried) { if (await refreshSess()) s = JSON.parse(localStorage.getItem('sess') || '{}'); }
  const r = await fetch(C.supabaseUrl + '/rest/v1/' + path, { ...opt,
    headers: { apikey: C.supabaseKey, Authorization: 'Bearer ' + s.token, 'Content-Type': 'application/json', ...(opt.headers || {}) } });
  if (r.status === 401 && !retried && await refreshSess()) return sb(path, opt, true);
  if (r.status === 401) throw new Error('ログインの有効期限が切れました。ページを再読み込みして、ログインし直してください（401）');
  if (!r.ok) throw new Error('読み込めませんでした（' + r.status + '）');
  if (r.status === 204) return null;
  const tx = await r.text(); if (!tx) return null; try { return JSON.parse(tx); } catch (e) { return null; }
}
// 期間: 今日・明日・今週（日誌タブがある日だけ。データは毎晩22時の同期分）
let PERIOD = 'today';
const addDays = (d, n) => { const x = new Date(d + 'T00:00:00+09:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' }); };
function range() {
  const t = today();
  if (PERIOD === 'tomorrow') return [addDays(t, 1), addDays(t, 1)];
  if (PERIOD === 'week') { const dow = (new Date(t + 'T00:00:00+09:00').getDay() + 6) % 7; return [addDays(t, -dow), addDays(t, 6 - dow)]; }
  return [t, t];
}
const PLABEL = { today: '今日', tomorrow: '明日', week: '今週' };
const periodTabs = view => '<p class="ptabs">' + Object.entries(PLABEL).map(([k, l]) =>
  `<button class="${k === PERIOD ? 'on' : ''}" onclick="PERIOD='${k}';renderLeoView('${view}')">${l}</button>`).join('') + '</p>';
const fmtDay = d => {
  const x = new Date(String(d) + 'T00:00:00+09:00');
  if (isNaN(x)) return String(d ?? '');
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', weekday: 'short' }).formatToParts(x);
  const get = t => (p.find(v => v.type === t) || {}).value || '';
  const wk = { Sun: '日', Mon: '月', Tue: '火', Wed: '水', Thu: '木', Fri: '金', Sat: '土' };
  return `${get('month')}/${get('day')}（${wk[get('weekday')] || ''}）`;
};
async function loadNikki() {
  if (DEMO) return DEMO_DATA.nikki.map(r => ({ ...r, day: today() }));
  const [a, b] = range();
  return sb(`leo_nikki?day=gte.${a}&day=lte.${b}&order=day,row_no`);
}
const byDay = rows => { const m = {}; rows.forEach(r => (m[r.day] = m[r.day] || []).push(r)); return Object.entries(m); };
const noTab = () => '<p>この期間の日誌タブがまだありません（日誌は毎朝作られ、夜22時に取り込みます）。</p>';
// 型表・管理表：ポータルで入力したもの（leo_master）があればそれを使い、なければGoogleからの写し（leo_sheet）
const sheetRows = async kind => { if (DEMO) return (MASTER_DEMO[kind] || DEMO_DATA[kind]);
  const m = await sb(`leo_master?kind=eq.${kind}&order=row_no`); return m.length ? m.map(r => r.data) : (await sb(`leo_sheet?kind=eq.${kind}&order=row_no`)).map(r => r.data); };
// 見本：児童Bは10月末の退所予定、児童Dは退所済み。本番の退所日は leo_child_info.left_on（型表は触らない）
const DEMO_LEFT_INFOS = [{ name: '児童A', transport_mode: '送迎あり', transport_note: '（見本）チャイルドシートのロックを確認する。', transport_note_image: 'demo' }, { name: '児童B', left_on: '2026-10-31', transport_mode: '送迎あり', soudan_office: '見本相談支援センター', soudan_person: '見本 相談員' }, { name: '児童D', left_on: '2026-09-30' }];
async function loadLeftIndex() {
  if (DEMO) return leftIndex(DEMO_LEFT_INFOS);
  try { const rows = await sb('leo_child_info?select=name,left_on&left_on=not.is.null'); return leftIndex(rows || []); }
  catch (e) { return {}; }
}
const leftMark = (idx, name, todayStr) => {
  const d = leftOnOf(idx, name); if (!d) return '';
  const on = d < todayStr, bg = on ? '#666' : '#c60';
  return ` <span style="background:${bg};color:#fff;border-radius:4px;padding:0 5px;font-size:12px">${on ? '退所' : '退所予定'} ${esc(String(d).replace(/-/g, '/'))}</span>`;
};
const MASTER_DEMO = {};
// ログイン中の職員の user_id（JWT の sub）。取れなければ ''。
// 事務は RLS で全員の staff_profiles を読めるので、必ず自分の行に絞る（絞らないと先頭の他人の行を自分と取り違える）。
function leoMyUid() {
  try {
    const t = JSON.parse(localStorage.getItem('sess') || '{}').token;
    const sub = JSON.parse(atob(String(t).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub;
    return /^[0-9a-f-]{36}$/i.test(sub || '') ? sub : '';
  } catch (e) { return ''; }
}
const leoMyProfileQ = cols => { const u = leoMyUid(); return 'staff_profiles?select=' + cols + (u ? '&user_id=eq.' + u : ''); };
async function myName() {
  if (DEMO) return DEMO_DATA.me;
  const p = await sb(leoMyProfileQ('nikki_name'));
  return p[0]?.nikki_name || '';
}
const same = (a, b) => a && b && a.replace(/\s/g, '') === b.replace(/\s/g, '');
// 車：日誌に車が入っていなければ、運転手から決める（齊藤・宮本＝アクア、中村友香＝フリード、それ以外の職員＝モコ）。保護者送迎・送迎なしは「—」。
function leoCarFor(driver, car) {
  const d = String(driver || '').replace(/\s/g, '');
  // 保護者送迎・送迎なしは、前の車が残っていても「—」（2026-11-17 大智くんの「アクア」）
  if (d && /保護者|送迎なし|^なし$|徒歩|自力/.test(d)) return '—';
  if (String(car || '').trim()) return car;
  if (!d) return '';
  if (/齊藤|斉藤|齋藤|^連|宮本/.test(d)) return 'アクア';   // 宮本さんの運転は記録上「齊藤」なのでアクア
  if (/中村友香|友香/.test(d)) return 'フリード';
  return 'モコ';
}
const LEO_PLAN_NOTE = '予定表から表示（日誌取り込み前）。車は日誌の取り込み後に出ます。';
function leoKidVal(obj, name) {
  if (!obj || !name) return '';
  if (obj[name] != null && obj[name] !== '') return obj[name];
  const want = String(name).replace(/\s/g, '');
  const key = Object.keys(obj).find(k => String(k).replace(/\s/g, '') === want);
  return key && obj[key] != null ? obj[key] : '';
}
// 送りの日誌時刻。児童ごとの着（kid_times）が利用終了の写しでなければそれを使う。共有便でもその子の着が先。
// 無ければ便の end_time（最後の着）、それも利用終了と同じなら start_time（乗り始め）。
function leoDropClock(e, name, useEnd) {
  const kid = String(leoKidVal(e && e.kid_times, name) || '').trim();
  const end = String((e && e.end_time) || '').trim();
  const start = String((e && e.start_time) || '').trim();
  const board = String(useEnd || '').trim();
  if (kid && kid !== board) return kid;
  if (end && end !== board) return end;
  return kid || end || start || '';
}
function leoPlanJobs(events) {
  const jobs = [];
  for (const e of events || []) {
    if (e.kind !== '迎え' && e.kind !== '送り') continue;
    const kids = (e.kids && e.kids.length) ? e.kids.slice() : (e.child ? [e.child] : ['']);
    kids.forEach(c => jobs.push({
      day: e.day, t: e.kind === '送り' ? leoDropClock(e, c, '') : (leoKidVal(e.kid_times, c) || e.start_time || ''), k: e.kind, c,
      p: leoKidVal(e.kid_places, c) || e.place || '', dr: e.staff || '', car: leoCarFor(e.staff, e.car),
    }));
  }
  jobs.sort((a, b) => (a.day || '').localeCompare(b.day || '') || (a.t || '99').localeCompare(b.t || '99') || (a.k === b.k ? 0 : a.k === '迎え' ? -1 : 1));
  return jobs;
}
const LEO_CAL_DEL = 'カレンダーで削除';
function leoCalHidden(e) {
  return !!(e && e.source === 'portal' && (e.title === LEO_CAL_DEL || e.note === LEO_CAL_DEL));
}
function leoAbsLabel(e) {
  if (!e) return '';
  const title = String(e.title || ''), note = String(e.note || '');
  if (title === '欠席（欠席時対応加算）' || note.includes('区分:欠席（欠席時対応加算）') || note.includes('区分：欠席（欠席時対応加算）')) return '欠席（欠席時対応加算）';
  if (title === 'キャンセル' || note.includes('区分:キャンセル') || note.includes('区分：キャンセル')) return 'キャンセル';
  return '';
}
function leoAbsContact(e) {
  const m = String((e && e.note) || '').match(/連絡日[:：]\s*(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : '';
}
function leoEvNewer(a, b) {
  const ta = Date.parse(a && a.updated_at), tb = Date.parse(b && b.updated_at);
  const na = Number.isFinite(ta) ? ta : 0, nb = Number.isFinite(tb) ? tb : 0;
  if (na !== nb) return na > nb;
  return (Number(a && a.id) || 0) >= (Number(b && b.id) || 0);
}
function leoPortalHits(events) {
  const best = new Map();
  const consider = (day, kind, name, e) => {
    if (!day || !name) return;
    const key = day + '|' + kind + '|' + ldNN(name);
    const prev = best.get(key);
    if (!prev || leoEvNewer(e, prev.e)) best.set(key, { e, name });
  };
  for (const e of events || []) {
    if (!e || e.source !== 'portal') continue;
    if (e.kind === '利用') consider(e.day, '利用', e.child, e);
    else if (e.kind === '迎え' || e.kind === '送り') {
      const kids = (e.kids && e.kids.length) ? e.kids : (e.child ? [e.child] : []);
      kids.forEach(k => consider(e.day, e.kind, k, e));
    }
  }
  return best;
}
function leoMergeNikki(rows, events) {
  const hits = leoPortalHits(events);
  const out = (rows || []).map(r => ({ ...r }));
  const use = new Map();
  out.forEach(r => { if (r.kind === '利用') use.set(r.day + '|' + ldNN(r.child), r); });
  const ensure = (day, name, create) => {
    const k = day + '|' + ldNN(name);
    let row = use.get(k);
    if (!row && create) {
      row = { day, kind: '利用', child: name, service: '', start_time: '', end_time: '', pick_time: '', pick_place: '', pick_driver: '', pick_car: '', drop_time: '', drop_place: '', drop_driver: '', drop_car: '', _added: true };
      out.push(row);
      use.set(k, row);
    }
    return row || null;
  };
  for (const [key, hit] of hits) {
    const kind = key.split('|')[1];
    const e = hit.e, name = hit.name, hidden = leoCalHidden(e);
    const row = ensure(e.day, name, !hidden);
    if (!row) continue;
    if (kind === '利用') {
      if (hidden) { row._hide = true; row._calUse = 'del'; }
      else {
        row._hide = false;
        row.start_time = e.start_time || '';
        row.end_time = e.end_time || '';
        row._calUse = true;
        if (e.child) row.child = e.child;
      }
    } else if (kind === '迎え') {
      if (hidden) { row._calPick = 'del'; row._pickWas = e.staff || row.pick_driver || ''; row.pick_time = ''; row.pick_place = ''; row.pick_driver = ''; }
      else {
        row.pick_time = leoKidVal(e.kid_times, name) || e.start_time || '';
        row.pick_place = leoKidVal(e.kid_places, name) || e.place || '';
        row.pick_driver = e.staff || '';
        row._calPick = true;
      }
    } else if (kind === '送り') {
      if (hidden) { row._calDrop = 'del'; row._dropWas = e.staff || row.drop_driver || ''; row.drop_time = ''; row.drop_place = ''; row.drop_driver = ''; }
      else {
        row.drop_time = leoDropClock(e, name, row.end_time);
        row.drop_place = leoKidVal(e.kid_places, name) || e.place || '';
        row.drop_driver = e.staff || '';
        row._calDrop = true;
      }
    }
  }
  // 型表（kata）の迎え・送り場所は、ポータルで上書きしていない行に載せる。
  // 日誌に旧スプシの場所が残っていても、型表＝マスターを正にする。時刻・担当は触らない。
  // （DB側は leo_nikki_from_events / leo_nikki_places_from_master でも同じ正を入れる）
  for (const e of events || []) {
    if (!e || e.source !== 'kata' || leoCalHidden(e)) continue;
    if (e.kind !== '迎え' && e.kind !== '送り') continue;
    const kids = (e.kids && e.kids.length) ? e.kids : (e.child ? [e.child] : []);
    for (const name of kids) {
      const row = ensure(e.day, name, false);
      if (!row) continue;
      const pl = leoKidVal(e.kid_places, name) || e.place || '';
      if (!pl) continue;
      if (e.kind === '迎え' && row._calPick !== true && row._calPick !== 'del') row.pick_place = pl;
      if (e.kind === '送り' && row._calDrop !== true && row._calDrop !== 'del') row.drop_place = pl;
    }
  }
  for (const e of events || []) {
    if (!e || e.source !== 'portal' || e.kind !== '休み' || !e.child) continue;
    const label = leoAbsLabel(e);
    if (!label) continue;
    const useHit = hits.get(e.day + '|利用|' + ldNN(e.child));
    if (useHit && !leoCalHidden(useHit.e) && useHit.e.source !== 'kata' && leoEvNewer(useHit.e, e)) continue;   // 型表の利用は毎回書き直されるので、カレンダーの休みを優先
    const row = ensure(e.day, e.child, true);
    if (!row) continue;
    row._hide = true;
    row._abs = label;
    row._absContact = leoAbsContact(e);
    row._calUse = 'del';
  }
  return out;
}
function demoCalEdits() {
  const d = typeof today === 'function' ? today() : '';
  return [
    { id: 9001, day: d, kind: '迎え', kids: ['児童A'], staff: '職員X', start_time: '14:50', place: '見本公園', kid_times: { '児童A': '14:50' }, kid_places: { '児童A': '見本公園' }, source: 'portal', updated_at: '2099-01-01T00:00:00.000Z' },
    { id: 9002, day: d, kind: '休み', child: '児童C', title: '欠席（欠席時対応加算）', note: '連絡日:' + d + '\n区分:欠席（欠席時対応加算）', source: 'portal', updated_at: '2099-01-01T00:00:00.000Z' },
  ];
}
function leoCalMark(on) { return on ? '<br><small>カレンダーで変更</small>' : ''; }
function leoPlanTableHtml(events, care) {
  const CARE = care || {}, jobs = leoPlanJobs(events), map = {}, days = [];
  jobs.forEach(j => { if (!map[j.day]) { map[j.day] = []; days.push(j.day); } map[j.day].push(j); });
  const cell = (v, ng) => v ? esc(v) : `<b style="color:#c00">${ng}</b>`;
  return days.map(d => `<h4>${fmtDay(d)}　予定表</h4><div class="sheet-scroll"><table class="sougei-view"><tr><th>時刻</th><th></th><th>児童</th><th>場所</th><th>担当</th><th>車</th></tr>${map[d].map(j =>
    `<tr><td>${esc(j.t)}</td><td>${esc(j.k)}</td><td>${esc(j.c)}${CARE[j.c] ? `<br><small style="color:#c60">⚠ ${esc(CARE[j.c])}</small>` : ''}</td><td>${esc(j.p)}</td><td>${cell(j.dr, '未定')}</td><td>${cell(j.car, '未定')}</td></tr>`).join('')}</table></div>`).join('');
}
function leoTileStatus(nikkiRows, events, day) {
  const all = (nikkiRows || []).filter(r => r.day === day);
  const ev = (events || []).filter(e => e.day === day);
  if (all.length) {
    const merged = leoMergeNikki(all, ev);
    const rs = merged.filter(r => r.kind === '利用' && !r._hide);
    if (!rs.length) return merged.some(r => r._hide) ? '0人' : '日誌なし';
    const bad = rs.reduce((n, r) => n + (r._calPick === 'del' ? 0 : (!r.pick_driver || !leoCarFor(r.pick_driver, r.pick_car) ? 1 : 0)) + (r._calDrop === 'del' ? 0 : (!r.drop_driver || !leoCarFor(r.drop_driver, r.drop_car) ? 1 : 0)), 0);
    return bad ? `<b style="color:#c00">未確定 ${bad}件</b>（${rs.length}人）` : `${rs.length}人・確定`;
  }
  const live = ev.filter(e => !leoCalHidden(e));
  const names = new Set();
  live.filter(e => e.kind === '利用' && e.child).forEach(e => names.add(String(e.child).replace(/\s/g, '')));
  if (!names.size) live.filter(e => e.kind === '迎え' || e.kind === '送り').forEach(e => {
    const kids = (e.kids && e.kids.length) ? e.kids : (e.child ? [e.child] : []);
    kids.forEach(k => k && names.add(String(k).replace(/\s/g, '')));
  });
  return names.size ? `予定表 ${names.size}人` : '日誌なし';
}
function leoKidTile(nikkiRows, events, day) {
  const all = (nikkiRows || []).filter(r => r.day === day);
  const ev = (events || []).filter(e => e.day === day);
  if (all.length) return leoMergeNikki(all, ev).filter(r => r.kind === '利用' && !r._hide).length + '人';
  const names = new Set();
  ev.filter(e => e.day === day && e.kind === '利用' && e.child && !leoCalHidden(e)).forEach(e => names.add(String(e.child).replace(/\s/g, '')));
  return names.size ? `予定 ${names.size}人` : '0人';
}
function leoKidWarnHtml(lines) {
  return lines && lines.length ? `<div style="background:#fff6e5;border-left:4px solid #e8833a;padding:6px 8px;margin:6px 0">${lines.map(x => '⚠ ' + esc(x)).join('<br>')}</div>` : '';
}
function leoFullChildName(name, roster) {
  const raw = String(name || '').trim();
  if (!raw) return '';
  const toks = typeof childTokens === 'function' ? childTokens(raw) : raw.split(/\s+/).filter(Boolean);
  if (toks.length >= 2) return typeof canonChildName === 'function' ? canonChildName(raw) : raw;
  if (typeof sameChildName !== 'function') return raw;
  const canon = n => typeof canonChildName === 'function' ? canonChildName(n) : String(n || '').trim();
  const hits = [...new Set((roster || []).filter(n => n && sameChildName(n, raw)).map(canon).filter(Boolean))];
  const longs = hits.filter(n => (typeof childTokens === 'function' ? childTokens(n) : String(n).split(/\s+/).filter(Boolean)).length >= 2);
  if (longs.length === 1) return longs[0];
  if (hits.length === 1) return hits[0];
  return typeof canonChildName === 'function' ? canonChildName(raw) : raw;
}
function leoFindChildPlan(plans, name) {
  const list = plans || [];
  const nn = s => String(s || '').replace(/\s/g, '');
  const hit = list.find(x => nn(x.name) === nn(name));
  if (hit) return hit;
  if (typeof sameChildName !== 'function') return null;
  const hits = list.filter(x => sameChildName(x.name, name));
  return hits.length === 1 ? hits[0] : null;
}
// leo_plans の本案本文を、今日の利用児童カード用の平文に直す（#T/#R は落とす）。
function leoReiwaFromIso(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  return `令和${+m[1] - 2018}年${+m[2]}月${+m[3]}日`;
}
function leoPlanMarkupPlain(t) {
  return String(t || '').split('\n').map(l => (l.startsWith('#T ') || l.startsWith('#R ')) ? l.slice(3) : l).join('\n');
}
function leoKidPlanFromLeoPlan(p) {
  if (!p || !String(p.honan || '').trim()) return null;
  return {
    name: p.child,
    term: p.term_no != null ? `${p.term_no}期` : '',
    period: [leoReiwaFromIso(p.start_on), leoReiwaFromIso(p.end_on)].filter(Boolean).join(' 〜 '),
    body: leoPlanMarkupPlain(p.honan),
    pending: !p.honan_consent_at,
    start_on: p.start_on || '',
    end_on: p.end_on || ''
  };
}
// 開始日が今日以前の本案のうち、開始日がいちばん新しいもの（SQLの leo_current_plan_id と同じ）。
// 次の期の計画書（ひな形・原案）を先に作っても、次の期の開始日になるまで前の期のまま。開始日を過ぎたら新しい期に切りかわる。
// どれも開始前なら、開始日がいちばん早いもの。前の期の終了日が次の期と重なっていても（例：前の期が4/30まで）、開始日で決める。
function leoCurrentKidPlans(leoPlans, day) {
  const by = new Map();
  const d = day || '';
  const nn = s => String(s || '').replace(/\s/g, '');
  const started = p => !d || !p.start_on || String(p.start_on) <= d;
  (leoPlans || []).forEach(p => {
    const converted = leoKidPlanFromLeoPlan(p);
    if (!converted) return;
    const key = nn(p.child);
    const prev = by.get(key);
    if (!prev) { by.set(key, converted); return; }
    const a = started(converted), b = started(prev);
    if (a !== b) { if (a) by.set(key, converted); return; }
    const cs = String(converted.start_on || ''), ps = String(prev.start_on || '');
    if (a ? cs > ps : cs < ps) by.set(key, converted);
  });
  return [...by.values()];
}
// 個別支援計画（管理）の本案を正とする。leo_child_plan は本案が無いときの控え。
function leoMergeKidPlans(childPlans, leoPlans, day) {
  const fromLeo = leoCurrentKidPlans(leoPlans, day);
  const nn = s => String(s || '').replace(/\s/g, '');
  const out = [];
  fromLeo.forEach(p => {
    const match = (childPlans || []).find(x => nn(x.name) === nn(p.name) || (typeof sameChildName === 'function' && sameChildName(x.name, p.name)));
    out.push({ ...p, name: (match && match.name) || p.name });
  });
  (childPlans || []).forEach(p => {
    if (out.some(x => nn(x.name) === nn(p.name) || (typeof sameChildName === 'function' && sameChildName(x.name, p.name)))) return;
    out.push({ name: p.name, term: p.term || '', period: p.period || '', body: p.body || '', pending: !!p.pending, source_url: p.source_url || '' });
  });
  return out;
}
// 今日の利用児童の計画は本文の展開だけ。Googleドキュメント等はここから開かない。
// 本案同意前でも本文があれば「計画（同意待ち）」として読める（同意済み扱いにはしない）。
function leoKidPlanHtml(name, plan) {
  const kind = plan && plan.pending ? '計画（同意待ち）' : '本計画';
  const label = `📋 ${kind}${plan && (plan.term || plan.period) ? `（${esc(plan.term || '')}　${esc(plan.period || '')}）` : ''}`;
  if (plan && String(plan.body || '').trim()) {
    return `<details style="margin-top:6px"><summary style="cursor:pointer;font-weight:bold;color:#36c">${label}を読む</summary><div style="white-space:pre-wrap;line-height:1.7;background:#f7f9fc;border:1px solid #dde;border-radius:6px;padding:10px;margin-top:6px">${planText(plan.body)}</div></details>`;
  }
  return `<p style="margin-top:6px"><small>本計画PDFはまだ登録されていません</small></p>`;
}
// 予定のサービス名は日誌の service ではなく leo_children.kind。児発／放デイ以外は推測しない。
function leoKindOf(name, rows) {
  const N = s => String(s || '').replace(/\s/g, '');
  const pick = list => {
    const kinds = [...new Set(list.map(r => String((r && r.kind) || '').trim()).filter(k => k === '児発' || k === '放デイ'))];
    return kinds.length === 1 ? kinds[0] : '';
  };
  const list = rows || [];
  const exact = list.filter(r => r && N(r.name) === N(name));
  if (exact.length) return pick(exact);
  if (typeof sameChildName !== 'function') return '';
  return pick(list.filter(r => sameChildName(r.name, name)));
}
function leoServiceLabel(kind) {
  if (kind === '児発') return '児童発達支援';
  if (kind === '放デイ') return '放課後等デイサービス';
  return '';
}
// マスタの kind が先。無いときだけ、日誌の service が児発／放デイそのものの場合に使う（「放課後等デイサービス」への読み替えはしない）。
function leoCardService(name, kinds, service) {
  return leoServiceLabel(leoKindOf(name, kinds)) || leoServiceLabel(String(service || '').trim()) || '未設定';
}
function leoKindSelect(value, attr, disabled) {
  const v = value === '児発' || value === '放デイ' ? value : '';
  const unset = v ? '' : '<option value="" selected>未設定</option>';
  const opt = (code, label) => `<option value="${code}" ${v === code ? 'selected' : ''}>${label}</option>`;
  return `<select ${attr} ${disabled ? 'disabled' : ''}>${unset}${opt('児発', '児発（児童発達支援）')}${opt('放デイ', '放デイ（放課後等デイサービス）')}</select>`;
}
async function leoChildKinds() {
  if (typeof DEMO !== 'undefined' && DEMO) return (DEMO_BILL.kids || []).map(k => ({ name: k.name, kind: k.kind }));
  let rows = [];
  try { rows = await sb('leo_children?select=name,kind&order=name') || []; } catch (e) { rows = []; }
  if (rows.length) return rows;
  try { rows = await sb('rpc/leo_child_kinds') || []; } catch (e) { rows = []; }
  return rows;
}
function leoChildWrite(kid, name) {
  const o = { ...kid };
  if (o.kind !== '児発' && o.kind !== '放デイ') delete o.kind;
  const hasOther = Object.entries(o).some(([k, v]) => k !== 'kind' && v && v !== '4600');
  if (!hasOther && !o.kind) return { skip: true };
  if (hasOther && !o.kind) return { error: 'サービス種別は、児発か放デイを選んでください。' };
  if (!hasOther) return { row: { name, kind: o.kind } };
  if (!/^\d{10}$/.test(o.jukyusha_no || '') || !/^\d{6}$/.test(o.city_no || '')) return { error: '受給者証番号は10桁・市町村番号は6桁の数字で入れてください（受給者証を入れない場合は受給者証の欄を空のままに）。' };
  o.name = name; o.cap_monthly = +o.cap_monthly; o.contract_days = o.contract_days ? +o.contract_days : null; o.contract_start = o.contract_start || null; o.contract_end = o.contract_end || null;
  o.first_date = o.first_date || null; if ('birth_date' in o) o.birth_date = o.birth_date || null; o.kinyu_no = o.kinyu_no ? +o.kinyu_no : null; o.gensan = o.gensan ? [o.gensan] : []; o.guardian_kana = o.guardian_kana || null; o.kana = o.kana || null; o.mushouka = !!o.mushouka;
  return { row: o };
}
function leoSougeiMineHtml(me, rows, events, care, opts) {
  const CARE = care || {};
  const logged = new Set((rows || []).map(r => r.day));
  const days = [...logged].sort();
  const body = days.map(d => {
    const merged = leoMergeNikki((rows || []).filter(r => r.day === d), (events || []).filter(e => e.day === d));
    const jobs = [];
    merged.filter(r => r.kind === '利用' && !r._hide).forEach(r => {
      if (r._calPick === 'del' ? same(r._pickWas, me) : same(r.pick_driver, me)) jobs.push({ t: r.pick_time, k: '迎え', c: r.child, p: r.pick_place, car: leoCarFor(r.pick_driver, r.pick_car), cal: r._calPick || false });
      if (r._calDrop === 'del' ? same(r._dropWas, me) : same(r.drop_driver, me)) jobs.push({ t: r.drop_time, k: '送り', c: r.child, p: r.drop_place, car: leoCarFor(r.drop_driver, r.drop_car), cal: r._calDrop || false });
    });
    jobs.sort((a, b) => (a.t || '99').localeCompare(b.t || '99'));
    const tr = j => `<tr><td>${j.cal === 'del' ? '' : esc(j.t || '')}</td><td>${esc(j.k)}</td><td>${esc(j.c)}${CARE[j.c] ? `<br><small style="color:#c60">⚠ ${esc(CARE[j.c])}</small>` : ''}${leoCalMark(!!j.cal)}</td><td>${j.cal === 'del' ? '' : esc(j.p || '')}</td><td>${j.cal === 'del' ? '' : esc(j.car || '')}</td></tr>`;
    return `<h4>${fmtDay(d)}</h4>` + (jobs.length ? `<table><tr><th>時刻</th><th></th><th>児童</th><th>場所</th><th>車</th></tr>${jobs.map(tr).join('')}</table>` : '<p>担当はありません。</p>');
  }).join('');
  const extra = (events || []).filter(e => !logged.has(e.day) && !leoCalHidden(e) && (e.kind === '迎え' || e.kind === '送り') && same(e.staff, me));
  const extraHtml = extra.length ? `${leoPlanTableHtml(extra, CARE)}` : '';
  const inner = `${body}${extraHtml}`;
  if (opts && opts.embedded) return inner || '<p>担当はありません。</p>';
  return `<h3>${PLABEL[PERIOD]}の送迎（${esc(me) || '名前未登録'} さんの担当）</h3>${periodTabs('sougei')}${demoNote()}${inner}<p class="note"><a href="#leo/sougeiall">みんなの送迎を見る</a></p>`;
}
function leoSougeiAllHtml(rows, events, care, opts) {
  const CARE = care || {};
  const logged = new Set((rows || []).map(r => r.day));
  const plan = (events || []).filter(e => !logged.has(e.day) && !leoCalHidden(e));
  const cell = (v, ng) => v ? esc(v) : `<b style="color:#c00">${ng}</b>`;
  const nikkiHtml = [...logged].sort().map(d => {
    const merged = leoMergeNikki((rows || []).filter(r => r.day === d), (events || []).filter(e => e.day === d));
    const rs = merged.filter(r => r.kind === '利用' && !r._hide);
    const gone = merged.filter(r => r.kind === '利用' && r._hide);
    if (!rs.length) return gone.length ? `<h4>${fmtDay(d)}</h4><p><small>カレンダーで変更（この日の利用なし）：${gone.map(r => esc(r.child)).join('、')}</small></p>` : '';
    const jobs = [];
    rs.forEach(r => {
      jobs.push({ t: r.pick_time, k: '迎え', c: r.child, p: r.pick_place, dr: r.pick_driver, car: leoCarFor(r.pick_driver, r.pick_car), cal: r._calPick || false });
      jobs.push({ t: r.drop_time, k: '送り', c: r.child, p: r.drop_place, dr: r.drop_driver, car: leoCarFor(r.drop_driver, r.drop_car), cal: r._calDrop || false });
    });
    jobs.sort((a, b) => (a.t || '99').localeCompare(b.t || '99') || (a.k === '迎え' ? -1 : 1));
    const bad = jobs.filter(j => j.cal !== 'del' && (!j.dr || !j.car)).length;
    const goneHtml = gone.length ? `<p><small>カレンダーで変更（この日の利用なし）：${gone.map(r => esc(r.child)).join('、')}</small></p>` : '';
    return `<h4>${fmtDay(d)}　${bad ? `<span style="color:#c00">未確定 ${bad}件</span>` : '全て確定'}</h4>${goneHtml}<div class="sheet-scroll"><table class="sougei-view"><tr><th>時刻</th><th></th><th>児童</th><th>場所</th><th>担当</th><th>車</th></tr>${jobs.map(j =>
      `<tr><td>${j.cal === 'del' ? '' : esc(j.t || '')}</td><td>${esc(j.k)}</td><td>${esc(j.c)}${CARE[j.c] ? `<br><small style="color:#c60">⚠ ${esc(CARE[j.c])}</small>` : ''}${leoCalMark(!!j.cal)}</td><td>${j.cal === 'del' ? '' : esc(j.p)}</td><td>${j.cal === 'del' ? '' : cell(j.dr, '未定')}</td><td>${j.cal === 'del' ? '' : cell(j.car, '未定')}</td></tr>`).join('')}</table></div>`;
  }).join('');
  const planHtml = plan.length ? `${leoPlanTableHtml(plan, CARE)}` : '';
  const body = (nikkiHtml || planHtml) ? `${nikkiHtml}${planHtml}` : noTab();
  if (opts && opts.embedded) return body || '<p>この日の送迎はありません。</p>';
  return `<h3>${PLABEL[PERIOD]}の送迎（全員分）</h3>${periodTabs('sougeiall')}${demoNote()}<p><a href="#leo/sougei">自分の担当だけ見る</a>　<small>変更はカレンダー・日誌が正です。赤字は未確定（担当者か車が空）。</small></p>${body}`;
}
const ldNN = s => String(s || '').replace(/\s/g, '');
const demoNote = () => DEMO ? '<p class="note">見本データです（架空）</p>' : '';

const LEO_VIEWS = {
  async sougei() {
    const [rows0, me, cc, LEFT] = await Promise.all([loadNikki(), myName(), DEMO ? [{ child: '児童A', note: '（見本）助手席の後ろ。降車時は母へ直接引き渡し。' }] : sb('leo_child_care').catch(() => []), loadLeftIndex()]);
    const rows = filterByLeftDay(rows0, LEFT);
    const CARE = Object.fromEntries(cc.filter(x => x.note).map(x => [x.child, x.note]));
    const days = byDay(rows.filter(r => r.kind === '利用'));
    return `<h3>${PLABEL[PERIOD]}の送迎（${esc(me) || '名前未登録'} さんの担当）</h3>${periodTabs('sougei')}${demoNote()}` + (days.length ? days.map(([d, rs]) => {
      const jobs = [];
      rs.forEach(r => {
        if (same(r.pick_driver, me)) jobs.push({ t: r.pick_time, k: '迎え', c: r.child, p: r.pick_place, car: leoCarFor(r.pick_driver, r.pick_car) });
        if (same(r.drop_driver, me)) jobs.push({ t: r.drop_time, k: '送り', c: r.child, p: r.drop_place, car: leoCarFor(r.drop_driver, r.drop_car) });
      });
      jobs.sort((a, b) => (a.t || '').localeCompare(b.t || ''));
      return `<h4>${fmtDay(d)}</h4>` + (jobs.length ? `<table><tr><th>時刻</th><th></th><th>児童</th><th>場所</th><th>車</th></tr>${jobs.map(j =>
        `<tr><td>${esc(j.t)}</td><td>${j.k}</td><td>${esc(j.c)}${CARE[j.c] ? `<br><small style="color:#c60">⚠ ${esc(CARE[j.c])}</small>` : ''}</td><td>${esc(j.p)}</td><td>${esc(j.car)}</td></tr>`).join('')}</table>` : '<p>担当はありません。</p>');
    }).join('') : noTab());
  },
  async sougeiall() {
    const [a, b] = range();
    const [rows0, ev0, cc, LEFT] = await Promise.all([
      loadNikki(),
      (typeof DEMO !== 'undefined' && DEMO && typeof demoCalEdits === 'function' ? demoCalEdits() : sb(`leo_events?day=gte.${a}&day=lte.${b}&kind=in.(利用,迎え,送り,休み)&order=day,start_time`).catch(() => [])),
      DEMO ? [] : sb('leo_child_care').catch(() => []),
      loadLeftIndex()]);
    const rows = filterByLeftDay(rows0, LEFT);
    const evs = typeof filterEventsByLeft === 'function' ? filterEventsByLeft(ev0 || [], LEFT) : (ev0 || []);
    const CARE = Object.fromEntries(cc.filter(x => x.note).map(x => [x.child, x.note]));
    return leoSougeiAllHtml(rows, evs, CARE);
  },
  async kids() {
    const [a, b] = range();
    const evPromise = DEMO ? Promise.resolve(demoCalEdits()) : sb(`leo_events?day=gte.${a}&day=lte.${b}&kind=in.(利用,迎え,送り,休み)&order=day,start_time`).catch(() => []);
    const [rows0, cc, ci, cp0, LEFT, ev0, kinds, lp] = await Promise.all([loadNikki(), DEMO ? [] : sb('leo_child_care').catch(() => []), DEMO ? [] : sb('leo_child_info?select=name,note').catch(() => []), DEMO ? [] : sb('leo_child_plan').catch(() => []), loadLeftIndex(), evPromise, leoChildKinds(), DEMO ? [] : sb('leo_plans?select=child,term_no,start_on,end_on,honan,honan_consent_at&order=start_on.desc').catch(() => [])]);
    const rows = filterByLeftDay(rows0, LEFT);
    const evs = typeof filterEventsByLeft === 'function' ? filterEventsByLeft(ev0 || [], LEFT) : (ev0 || []);
    const N = s => String(s || '').replace(/\s/g, '');
    const days = byDay(rows);
    const cp = leoMergeKidPlans(cp0 || [], lp || [], today());
    const planOf = c => leoFindChildPlan(cp, c);
    const roster = [...ci.map(x => x.name), ...cp.map(x => x.name), ...cc.map(x => x.child)].filter(Boolean);
    const disp = c => leoFullChildName(c, roster);
    const msg = c => [...cc.filter(x => (typeof sameChildName === 'function' ? sameChildName(x.child, c) : N(x.child) === N(c)) && x.note).map(x => '送迎の配慮：' + x.note), ...ci.filter(x => (typeof sameChildName === 'function' ? sameChildName(x.name, c) : N(x.name) === N(c)) && x.note).map(x => 'メモ：' + x.note)];
    const head = `<h3>${PLABEL[PERIOD]}の利用児童</h3>${periodTabs('kids')}${demoNote()}<p><small>伝達事項は <a href="#leo/userinfo">利用者情報</a>（メモ・送迎の配慮）に書いたものです。</small></p>`;
    const ride = (label, flag, time, place, driver) => flag === 'del' ? `${label}：カレンダーで変更` : `${label}：${esc(time)} ${esc(place || '')}（${esc(driver) || '未定'}）`;
    if (!days.length && !DEMO) {
      let ev = evs.filter(e => e.kind === '利用' && e.child && !leoCalHidden(e));
      if (!ev.length) {
        try { ev = await sb(`leo_events?day=gte.${a}&day=lte.${b}&kind=eq.利用&order=day,start_time`); } catch (e) { ev = []; }
        ev = typeof filterEventsByLeft === 'function' ? filterEventsByLeft(ev || [], LEFT) : (ev || []);
        ev = (ev || []).filter(e => e.child && !leoCalHidden(e));
      }
      const absEvents = (evs || []).filter(e => e.kind === '休み' && e.child && leoAbsLabel(e));
      const absBy = {};
      absEvents.forEach(e => { (absBy[e.day] = absBy[e.day] || []).push(e); });
      const absBlock = Object.keys(absBy).sort().map(d => `<h4>${fmtDay(d)}</h4><p>欠席：${absBy[d].map(e => `${esc(disp(e.child))}（${esc(leoAbsLabel(e))}${leoAbsContact(e) ? '・連絡 ' + esc(leoAbsContact(e)) : ''}）`).join('、')}</p>`).join('');
      if (ev.length) {
        const by = {};
        ev.forEach(e => { (by[e.day] = by[e.day] || []).push(e); });
        return head + `<p class="note">予定表から表示（日誌取り込み前）</p>` + Object.keys(by).sort().map(d => `<h4>${fmtDay(d)}（${by[d].length}人）</h4>${by[d].map(e =>
          `<div class="card" style="margin:8px 0"><b style="font-size:18px">${esc(disp(e.child))}</b>　${esc(leoCardService(e.child, kinds, ''))}　${esc(e.start_time || '')}〜${esc(e.end_time || '')}${leoKidWarnHtml(msg(e.child))}${leoKidPlanHtml(e.child, planOf(e.child))}</div>`).join('')}`).join('') + absBlock;
      }
      if (absBlock) return head + absBlock;
    }
    if (!days.length) return head + noTab();
    return head + days.map(([d, rs]) => {
      const merged = leoMergeNikki(rs, evs.filter(e => e.day === d));
      const use = merged.filter(r => r.kind === '利用' && !r._hide);
      const calAbs = merged.filter(r => r._abs);
      const absNames = new Set(calAbs.map(r => N(r.child)));
      const abs = merged.filter(r => r.kind === '欠席' && !absNames.has(N(r.child)));
      const gone = merged.filter(r => r.kind === '利用' && r._hide && !r._abs);
      const absHtml = calAbs.map(r => `${esc(disp(r.child))}（${esc(r._abs)}${r._absContact ? '・連絡 ' + esc(r._absContact) : ''}）`).concat(abs.map(r => esc(disp(r.child))));
      return `<h4>${fmtDay(d)}（${use.length}人）</h4>${use.map(r => { const m = msg(r.child);
        const note = (r._calUse === true || r._calPick === true || r._calDrop === true) ? '<br><small>カレンダーで変更</small>' : '';
        return `<div class="card" style="margin:8px 0"><b style="font-size:18px">${esc(disp(r.child))}</b>　${esc(leoCardService(r.child, kinds, r.service))}　${esc(r.start_time)}〜${esc(r.end_time)}<br><small>${ride('迎え', r._calPick, r.pick_time, r.pick_place, r.pick_driver)}／${ride('送り', r._calDrop, r.drop_time, r.drop_place, r.drop_driver)}</small>${note}
        ${leoKidWarnHtml(m)}${leoKidPlanHtml(r.child, planOf(r.child))}</div>`; }).join('')}
        ${gone.length ? `<p><small>カレンダーで変更（この日の利用なし）：${gone.map(r => esc(disp(r.child))).join('、')}</small></p>` : ''}
        ${absHtml.length ? `<p>欠席：${absHtml.join('、')}</p>` : ''}`;
    }).join('');
  },
  async kata() {
    return renderMasterEditor('kata');
  },
  async keikaku() {
    const [rows, LEFT] = await Promise.all([trackRows(), loadLeftIndex()]);
    const tday = today(), t = new Date(tday + 'T00:00:00+09:00'), mg = canManage();
    const due = r => { // 期限＝次期開始月の1日。送付目安日が「至急」なら期限切れ扱い
      const m = String(r['次期開始月']).match(/(\d{4})年(\d{1,2})月/); return m ? new Date(+m[1], +m[2] - 1, 1) : null; };
    const level = r => { const d = due(r), done = r['本案署名'] === '済';
      if (done) return ['ok', '本案署名済'];
      if (r['フォーム送付目安日'] === '至急' || (d && d < t)) return ['over', '期限切れ'];
      if (d && (d - t) / 864e5 <= 30) return ['soon', '30日以内'];
      return ['', '']; };
    const editLink = name => mg
      ? `<p style="margin:8px 0 0"><a href="#leo/plan?edit=${encodeURIComponent(name)}">管理表の行を直す（個別支援計画）</a></p>`
      : '';
    const card = ({ r, l }) => `<div class="card rec kk ${leftDone(LEFT, r['児童名'], tday) ? '' : l[0]}"><b>${esc(r['児童名'])}</b>${leftMark(LEFT, r['児童名'], tday)} ${l[1] && !leftDone(LEFT, r['児童名'], tday) ? `<span class="badge">${l[1]}</span>` : ''}
        <br>${esc(r['現在の期'])}・${esc(r['現在の計画期間'])}<br>次期開始：<b>${esc(r['次期開始月'])}</b>　フォーム送付目安：${esc(r['フォーム送付目安日'])}
        <br><small>フォーム回答 ${esc(r['フォーム回答日']) || 'なし'}／計画書 ${esc(r['計画書作成'])}／原案署名 ${esc(r['原案署名'])}／本案署名 ${esc(r['本案署名'])}</small>${editLink(r['児童名'])}</div>`;
    const list = rows.map(r => ({ r, l: level(r), d: due(r) })).sort((a, b) => (a.d || 0) - (b.d || 0));
    const live = list.filter(x => !leftDone(LEFT, x.r['児童名'], tday)), gone = list.filter(x => leftDone(LEFT, x.r['児童名'], tday));
    return `<h3>個別支援計画 管理表</h3>${demoNote()}<p class="note">赤＝期限切れ、黄＝30日以内。期限は「次期開始月」の1日として計算しています。退所日を過ぎた児童は下に分けています（行は残しています）。${mg ? '各カードの「管理表の行を直す」から、<a href="#leo/plan">個別支援計画（管理）</a>の同じ欄を開けます。' : ''}</p>` +
      live.map(card).join('') + (gone.length ? `<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:bold">退所した児童（${gone.length}人・記録は残しています）</summary>${gone.map(card).join('')}</details>` : '');
  },
  async edits() {
    if (ROLE !== '事務') return '<p>事務の方だけが見られる画面です。</p>';
    let rows;
    if (DEMO) rows = DEMO_DATA.edits;
    else {
      const [e, p] = await Promise.all([sb('leo_edits?order=edited_at.desc&limit=100'), sb('staff_profiles?select=user_id,nikki_name')]);
      const nm = Object.fromEntries(p.map(x => [x.user_id, x.nikki_name]));
      rows = e.map(x => ({ ...x, who: nm[x.edited_by] || '（不明）', edited_at: new Date(x.edited_at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }) }));
    }
    const label = Object.fromEntries([...NIKKI_FIELDS, ['meal', '食事'], ['snack', 'おやつ']]);
    const cnt = st => rows.filter(r => r.status === st).length;
    return `<h3>直した所</h3>${demoNote()}<p class="note">職員がポータルで直した内容（最新100件）。直すと1分ほどで日誌に反映されます。<b>衝突</b>は日誌が先に変わっていたため反映していないもの。日誌を見て必要ならもう一度直してください。</p>
      <p>衝突 <b style="color:#d33">${cnt('衝突')}</b>件・反映待ち ${cnt('未反映')}件・反映済 ${cnt('反映済')}件</p>` +
      (rows.length ? `<table><tr><th>日付・行</th><th>項目</th><th>前 → 後</th><th>状態</th></tr>${rows.map(r =>
        `<tr${r.status === '衝突' ? ' style="background:#fdecec"' : ''}><td>${esc(r.day)}<br><small>${esc(r.row_key)}行</small></td><td>${esc(label[r.field] || r.field)}<br><small>${esc(r.who)} ${esc(r.edited_at)}</small></td><td><s>${esc(r.old_value)}</s> → <b>${esc(r.new_value)}</b></td><td>${esc(r.status)}${r.apply_note && r.status !== '反映済' ? `<br><small>${esc(r.apply_note)}</small>` : ''}</td></tr>`).join('')}</table>` : '<p>まだ修正はありません。</p>');
  },
  async nikki() {
    PERIOD = 'today';
    const day = nkDay();
    if (!DEMO) await leoRecordDay(day);
    const [rowsAll, kinds, flags, left] = await Promise.all([
      (DEMO || day === today()) ? loadNikki() : sb(`leo_nikki?day=eq.${day}&order=row_no`),
      leoChildKinds(),
      DEMO ? Promise.resolve(leoDemoAbsFlags(day)) : sb(`leo_day_flags?day=eq.${day}&select=day,child,absent_support,absent_note`).catch(() => []),
      loadLeftIndex()]);
    const rows = (rowsAll || []).filter(r => r.kind === '利用' || r.kind === '欠席');
    const use = rows.filter(r => r.kind === '利用');
    const abs = rows.filter(r => r.kind === '欠席');
    let act = [];
    const bundle = await leoLoadDayBundle(day);
    // 運転手欄のプルダウン：届け出名（宮本→齊藤連）に揃え、保護者も選べる。横田　祥はそのまま。
    const drvRaw = await leoDriverNames().catch(() => []);
    const drvNames = [...drvRaw.filter(n => filingDriverName(n) === n), ...drvRaw.map(n => filingDriverName(n)), '保護者'];
    if (!DEMO) try { act = await sb(`leo_activity?day=eq.${day}`); } catch (e) { }
    // 運転手欄の候補は実態のシフト（leo_shift.js）で絞る：その日の時刻に入っている非常勤＋常勤。休みの人は外す。入力済みの値はそのまま残す
    const shData = typeof shiftLoad === 'function' ? await shiftLoad(day, day).catch(() => null) : null;
    const A = Object.fromEntries(act.map(x => [String(x.child || '').replace(/\s/g, ''), x]));
    const meals = leoMealByChild(bundle.meals);
    LEO_SNACK_YEN = bundle.yen !== false;
    const kids = [
      ...use.map(r => {
        const a = A[String(r.child || '').replace(/\s/g, '')];
        const actVal = (a && a.text) || r.activity || '';
        const mealRec = meals[leoMealNorm(r.child)];
        const labelOf = Object.fromEntries(NIKKI_FIELDS);
        const fieldHtml = (f, raw) => {
          const shown = nikkiShownValue(f, raw);
          const attrs = `data-row="${r.row_no}" data-child="${esc(r.child)}" data-f="${f}" data-old="${esc(raw)}"`;
          return f === 'activity'
            ? `<label>${labelOf[f]}<textarea rows="3" ${attrs}>${esc(shown)}</textarea></label>`
            : DRIVER_PICK[f] ? `<label>${labelOf[f]}<select class="nk-driver" ${attrs}>${shData && typeof shiftOptionsHtml === 'function' ? shiftOptionsHtml(drvNames, shData, day, f === 'pick_driver' ? r.pick_time : r.drop_time, shown) : driverOptionsHtml(drvNames, shown)}</select></label><label>車<input class="nk-car" value="${esc(leoCarFor(r[f], r[f === 'pick_driver' ? 'pick_car' : 'drop_car']) || '')}" readonly tabindex="-1"></label>`
            : `<label>${labelOf[f]}<input ${attrs} value="${esc(shown)}"></label>`;
        };
        const rideRows = NIKKI_RIDE_ROWS.map(fs => `<div class="nk-row">${fs.map(f => fieldHtml(f, r[f] ?? '')).join('')}</div>`).join('');
        const card = `<div class="card rec"><b>${esc(r.child)}</b>（${esc(leoCardService(r.child, kinds, r.service))}）${a ? `<small>　活動記録：${esc(a.source)}</small>` : ''}
        ${fieldHtml('activity', actVal)}
        ${rideRows}
        ${leoMealBox(r.child, mealRec, r, false, false, true)}</div>`;
        return { child: r.child, kind: '利用', filled: leoNikkiFilledUse(r, actVal, mealRec), html: card };
      }),
      ...abs.map(r => {
        const flag = leoAbsFlag(flags, r.child);
        return { child: r.child, kind: '欠席', filled: leoNikkiFilledAbs(flag), html: leoAbsCardHtml(r.child, flag, false, day, drvRaw) };
      }),
    ];
    const noteOpen = leoFoldOpen('leo_nikki_note_open');
    return `<h3 class="nk-fold-h">${leoFoldBtn('leo_nikki_note_open', 'nk_note', leoDayRed(day, day === today() ? '今日' : fmtDay(day)) + 'の日誌（見る・直す）')}</h3>${nkDayNav(day)}${demoNote()}<p class="note" id="nk_note"${noteOpen ? '' : ' hidden'}>ポータルの日誌が正です。直すのはこの画面です（元のGoogleシートは使いません）。予定の利用児童を出し、開始・終了を保存するとサービス提供実績に載ります。欠席の子もここに出ます。欠席時対応（誰に連絡したか、何を話したか、次の利用）を書いて、加算対応をしたらチェックを入れて保存してください。活動記録はLINE報告から入ります（である調のボット文があればそれを使い、無ければ補います）。食事提供と食事メニューは、この画面の総合日誌と各児童の欄に書きます。運転手欄は届け出上の担当名です（送迎・予定の画面は実際の運転者のままです）。</p>` +
      leoDayLogHtml(day, bundle.log, 'nk', bundle.missing) +
      leoNikkiKidBar(kids) +
      kids.map((k, i) => leoNikkiChildWrap(i, k.kind, k.child, k.html)).join('') +
      (bundle.yen === false ? '<p class="note">おやつの金額を保存するには、supabase/leo_meal_snack_yen.sql を実行してください。あり／なしはこれまでどおり保存できます。</p>' : '') +
      `<button onclick="saveNikki()">保存する</button><div id="saved"></div>` +
      leoAbsAddHtml('nk', day, leoAbsChoices(rows, kinds, left, day));
  },
  async jisseki() {
    const pack = await leoLoadJissekiMonth(JIS_MONTH);
    const jis = pack.jis, nk = pack.nk, meals = pack.meals, missing = pack.missing;
    const [yy, mm] = JIS_MONTH.split('-');
    const head = `<h3>実績記録</h3>${demoNote()}
      <p class="noprint"><a class="back" href="#leo/jidobetsu" onclick="jdFromJisseki()">サービス提供実績記録</a></p>
      <p class="ptabs"><button onclick="jisShift(-1)">← 前の月</button> <b>${yy}年${+mm}月</b> <button onclick="jisShift(1)">次の月 →</button></p>
      <p class="note">児童を選ぶと、その子の月と日が見えます。開始・終了を保存すると日誌から実績へ載ります。食事提供とこの日の記録はここに書きます。国保連の請求は簡易入力に手で打ってください。利用料・加算は出しません。</p>
      ${missing ? '<p style="color:#c00">食事の保存場所がまだありません（supabase/leo_meal_log.sql を実行してください）。見ることはできます。</p>' : ''}`;
    const names = leoJissekiChildren(JIS_MONTH, jis, nk);
    JIS_NAMES = names;
    if (!JIS_CHILD || !names.some(n => leoMealNorm(n) === leoMealNorm(JIS_CHILD))) {
      JIS_CHILD = '';
      return head + (names.length ? names.map((n, i) => {
        const sum = leoChildMonth(n, JIS_MONTH, jis, nk, meals);
        return `<button type="button" class="card" style="text-align:left;background:#fff;color:#222" onclick="jisPick(${i})"><b>${esc(n)}</b><br><small>出席 ${sum.use}日・欠席 ${sum.abs}日</small></button>`;
      }).join('') : '<p>この月の利用はまだありません。</p>');
    }
    const sum = leoChildMonth(JIS_CHILD, JIS_MONTH, jis, nk, meals);
    sum.days.forEach(d => { d.trip = filingTripDrivers(d); });
    const day = sum.days.find(d => d.day === JIS_DAY);
    return head + `<p><button type="button" class="back" onclick="jisBackKids()">← 児童の一覧</button></p>
      <h4>${esc(JIS_CHILD)}</h4><p>出席 <b>${sum.use}</b>日・欠席 <b>${sum.abs}</b>日</p>` +
      (sum.days.length ? sum.days.map(d => `<button type="button" class="ptabs" style="width:auto;margin:4px 6px 4px 0;padding:8px 12px;background:${d.day === JIS_DAY ? 'var(--main)' : '#fff'};color:${d.day === JIS_DAY ? '#fff' : '#222'}" onclick="jisOpen('${d.day}')">${esc(fmtDay(d.day))} ${esc(d.status || '')}</button>`).join('') : '<p>この月の記録はまだありません。</p>') +
      (day ? leoJisDayHtml(day) : '<p class="note">日を選ぶと、その日の実績と食事提供を書けます。</p>');
  },
};

// 実績記録と同じ月の読み込み。児童別表示もここを使う（日数・時刻・食事の出どころを分けない）。
async function leoLoadJissekiMonth(month, demoPack) {
  const [y, m] = String(month || '').split('-').map(Number), last = new Date(y, m, 0).getDate();
  const a = month + '-01', b = month + '-' + String(last).padStart(2, '0');
  const cap = today();
  if (!DEMO && a <= cap) {
    try { await sb('rpc/leo_record_span', { method: 'POST', body: JSON.stringify({ p_from: a, p_to: b < cap ? b : cap }) }); } catch (e) { }
  }
  // 明日から先の日：日誌の行がもうある日だけ、カレンダーの変更（休み・キャンセルなど）を日誌と実績に入れ直す（ゆか先生指定 2026-11-18）
  if (!DEMO && b > cap) {
    try {
      const from = a > cap ? a : addDays(cap, 1);
      const rows = await sb(`leo_nikki?day=gte.${from}&day=lte.${b}&select=day`) || [];
      const days = [...new Set(rows.map(r => String(r.day).slice(0, 10)))];
      await Promise.all(days.map(async d => {
        try {
          await sb('rpc/leo_nikki_from_events', { method: 'POST', body: JSON.stringify({ p_day: d }) });
          await sb('rpc/leo_jisseki_from_nikki', { method: 'POST', body: JSON.stringify({ p_day: d }) });
        } catch (e) { }
      }));
    } catch (e) { }
  }
  if (DEMO) {
    if (demoPack) return demoPack;
    const demo = leoDemoJisseki(month);
    return { jis: demo.jis, nk: demo.nk, meals: leoDemoExtras(today()).meals.filter(r => r.day >= a && r.day <= b), missing: false, jippi: [] };
  }
  const [jRows, nRows, mealPack] = await Promise.all([
    sb(`leo_jisseki?day=gte.${a}&day=lte.${b}&order=day,child`),
    sb(`leo_nikki?day=gte.${a}&day=lte.${b}&kind=in.(利用,欠席)&select=day,row_no,child,kind,service,start_time,end_time,pick_driver,drop_driver,meal,snack,activity&order=day,row_no`),
    leoLoadMonthMeals(a, b)]);
  return { jis: jRows || [], nk: nRows || [], meals: mealPack.rows, missing: mealPack.missing, jippi: [] };
}
// 見本の児童別表示。名前は架空。お昼・おやつは実費表と同じ形で渡し、leoJidoBetsu に出す。
function leoJidoDemo(month) {
  const day = n => month + '-' + String(n).padStart(2, '0');
  const jis = [], nk = [], meals = [];
  const add = (n, child, status, extra) => {
    const d = day(n), x = extra || {}, absent = status === '欠席';
    jis.push({ day: d, child, status, start_time: absent ? '' : (x.start || ''), end_time: absent ? '' : (x.end || ''), source: 'ポータル' });
    nk.push({ day: d, child, kind: absent ? '欠席' : '利用', row_no: n, service: x.service || '', start_time: absent ? '' : (x.start || ''), end_time: absent ? '' : (x.end || ''), pick_driver: absent ? '' : (x.pick || ''), drop_driver: absent ? '' : (x.drop || ''), meal: '', snack: '' });
    if (x.meal || x.snack || x.note) meals.push({ day: d, child, meal: x.meal || '', snack: x.snack || '', snack_yen: x.snack === 'あり' ? (x.yen == null ? 0 : x.yen) : null, meal_note: '', day_note: x.note || '' });
  };
  [[2, '10:00', '13:00'], [3, '14:45', '17:00'], [5, '10:00', '13:00', '（見本）公園のあと静かに過ごせた'], [6, '14:45', '17:00'], [9, '10:00', '13:00'], [10, '14:45', '17:00'], [12, '10:00', '15:30']].forEach(row => {
    add(row[0], '児童C', '出席', { start: row[1], end: row[2], pick: '職員X', drop: '職員Y', meal: 'あり', snack: 'なし', service: '児発', note: row[3] || '' });
  });
  add(4, '児童C', '欠席', { service: '児発' });
  add(2, '児童A', '出席', { start: '15:00', end: '17:30', pick: '職員Y', drop: '保護者', meal: 'なし', snack: 'あり', yen: 150, service: '放デイ' });
  add(8, '児童A', '出席', { start: '10:00', end: '12:00', pick: '送迎なし', drop: '送迎なし', meal: 'あり', snack: 'なし', service: '放デイ' });
  const inMonth = r => String(r.day || '').slice(0, 7) === month;
  const jippiDays = meals.filter(inMonth).map(r => ({
    child: r.child, day: r.day,
    lunch: r.meal === 'あり' ? 300 : 0,
    snack: r.snack === 'あり' ? (r.snack_yen == null ? 0 : Number(r.snack_yen) || 0) : 0,
  })).filter(r => r.lunch || r.snack);
  const sum = {};
  jippiDays.forEach(r => {
    const k = r.child;
    sum[k] = sum[k] || { lunch: 0, snack: 0 };
    sum[k].lunch += r.lunch;
    sum[k].snack += r.snack;
  });
  const jippi = [
    { child: '児童C', guardian: '保護者C', burden: 2589, lunch: (sum['児童C'] || {}).lunch || 0, snack: (sum['児童C'] || {}).snack || 0, adjust_yen: 0 },
    { child: '児童A', guardian: '保護者A', burden: 1000, lunch: (sum['児童A'] || {}).lunch || 0, snack: (sum['児童A'] || {}).snack || 0, adjust_yen: 0 },
  ];
  jippi.forEach(r => { r.pay_link = null; r.pay_link_amount = null; });
  const c = jippi.find(r => r.child === '児童C');
  if (c) { c.pay_link = 'https://square.link/u/demo'; c.pay_link_amount = leoJippiAmt(c); }
  return { jis, nk, meals, missing: false, jippi, jippiDays };
}
let JD_MONTH = today().slice(0, 7);
let JD_CHILD = '';
let JD_TOUCHED = false;
function jdMonth(v) {
  if (!/^\d{4}-\d{2}$/.test(v || '')) return;
  JD_MONTH = v;
  renderLeoView('jidobetsu');
}
function jdPick(name) {
  JD_CHILD = name || '';
  JD_TOUCHED = true;
  renderLeoView('jidobetsu');
}
function jdFromJisseki() {
  JD_MONTH = JIS_MONTH;
  JD_CHILD = JIS_CHILD || '';
  JD_TOUCHED = !!JD_CHILD;
}
function leoJidoBurden(rows, child) {
  const hit = (rows || []).find(r => r && leoMealNorm(r.child) === leoMealNorm(child));
  return hit ? Number(hit.burden || 0) : 0;
}
function leoJidoService(child, kinds, nk) {
  const row = (nk || []).find(r => r && leoMealNorm(r.child) === leoMealNorm(child) && r.service);
  return leoCardService(child, kinds, row && row.service);
}
function leoJippiAmt(r) {
  return Number((r && r.lunch) || 0) + Number((r && r.snack) || 0) + Number((r && r.burden) || 0) + Number((r && r.adjust_yen) || 0);
}
function leoJippiLinkOk(r) {
  return !!(r && r.pay_link && Number(r.pay_link_amount) === leoJippiAmt(r));
}
function leoKakuninLineText(child, month, url) {
  const m = +String(month || '').slice(5);
  const name = String(child || '').replace(/\s/g, '');
  return `レオです。${name}さんの${m}月分のご利用実績の確認をお願いします。\n\n下のリンクを開いて、内容をご確認ください。\n\n${url}\n\nよろしくお願いいたします。\n\nレオ`;
}
function jdMatchLink(links, child) {
  return (links || []).find(l => l && (leoMealNorm(l.child) === leoMealNorm(child) || (typeof sameChildName === 'function' && sameChildName(l.child, child))));
}
async function jdConfirmPack(child, month) {
  const demoUrl = () => (typeof KK_URL === 'function' ? KK_URL('').replace('t=', 'demo=1') : 'kakunin.html?demo=1');
  if (typeof DEMO !== 'undefined' && DEMO) {
    const url = demoUrl();
    const sentKey = child + '|' + month;
    return { ok: true, url, text: leoKakuninLineText(child, month, url), token: 'demo', line_sent_at: (typeof JD_DEMO_SENT !== 'undefined' && JD_DEMO_SENT[sentKey]) || null, confirmed: false };
  }
  let links = [];
  try { links = await sb(`leo_confirm_links?month=eq.${month}&select=token,child,month,line_sent_at`) || []; }
  catch (e) { return { ok: false, err: e.message || String(e) }; }
  let hit = jdMatchLink(links, child);
  if (!hit && typeof canManage === 'function' && canManage()) {
    try {
      await sb('rpc/leo_confirm_make_links', { method: 'POST', body: JSON.stringify({ p_month: month }) });
      links = await sb(`leo_confirm_links?month=eq.${month}&select=token,child,month,line_sent_at`) || [];
      hit = jdMatchLink(links, child);
    } catch (e) { return { ok: false, err: e.message || String(e) }; }
  }
  if (!hit) return { ok: false, missing: true };
  const url = KK_URL(hit.token);
  let confirmed = false;
  try {
    const conf = await sb(`leo_confirmations?token=eq.${encodeURIComponent(hit.token)}&select=confirm,submitted_at&order=id.desc&limit=1`) || [];
    confirmed = !!(conf[0] && conf[0].submitted_at);
  } catch (e) {}
  return { ok: true, url, text: leoKakuninLineText(child, month, url), token: hit.token, line_sent_at: hit.line_sent_at || null, confirmed };
}
function jdStatusText(pack) {
  if (pack && pack.confirmed) return '確認済み';
  if (pack && pack.line_sent_at) return '送りました（返事待ち）';
  return 'まだ送っていません';
}
function jdStatusLine(pack) {
  return jdStatusText(pack);
}
function jdConfirmHtml(pack, pay) {
  if (!pack || pack.err) {
    return `<div class="card jd-confirm noprint"><h4>保護者へ送る</h4><p>${esc((pack && pack.err) || '確認リンクを作れませんでした。')}</p></div>`;
  }
  if (pack.missing) {
    return `<div class="card jd-confirm noprint"><h4>保護者へ送る</h4><p>確認リンクがまだありません。</p></div>`;
  }
  return `<div class="card jd-confirm noprint"><h4>保護者へ送る</h4>
    <p><span id="jd_status">${esc(jdStatusLine(pack))}</span>
    <button type="button" id="jd_copy" style="width:auto" onclick="jdCopyLine(this)">コピー</button>
    <a href="https://chat.line.biz/" target="_blank" rel="noopener" style="width:auto;display:inline-block">公式LINEを開く</a></p>
    <p id="jd_kk_msg" style="color:#b00"></p>
  </div>`;
}
let JD_DEMO_PAY = {};
let JD_DEMO_SENT = {};
async function jdLoadPay(child, month) {
  if (typeof DEMO !== 'undefined' && DEMO) {
    const pack = typeof leoJidoDemo === 'function' ? leoJidoDemo(month) : { jippi: [] };
    let row = (pack.jippi || []).find(r => r && leoMealNorm(r.child) === leoMealNorm(child));
    if (row && JD_DEMO_PAY[child + '|' + month] && !leoJippiLinkOk(row)) {
      row = Object.assign({}, row, { pay_link: 'https://square.link/u/demo', pay_link_amount: leoJippiAmt(row) });
    }
    return row || null;
  }
  const rows = await sb(`leo_jippi?ym=eq.${month}&select=child,lunch,snack,burden,adjust_yen,adjust_note,pay_link,pay_link_amount,guardian,paid_at`) || [];
  return (rows || []).find(r => r && leoMealNorm(r.child) === leoMealNorm(child)) || null;
}
async function jdCopyLine(b) {
  const say = t => { const el = document.getElementById('jd_kk_msg'); if (el) el.textContent = t || ''; };
  const child = JD_CHILD, month = JD_MONTH;
  if (!child || !month) return;
  if (b) { b.disabled = true; b.textContent = 'コピー'; }
  say('');
  try {
    let pack = await jdConfirmPack(child, month);
    if (!pack || pack.err || pack.missing || !pack.url) throw new Error((pack && pack.err) || '確認リンクがありません。');
    const text = leoKakuninLineText(child, month, pack.url);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      prompt('コピーしてください', text);
    }
    if (typeof DEMO !== 'undefined' && DEMO) {
      JD_DEMO_SENT[child + '|' + month] = new Date().toISOString();
      pack.line_sent_at = JD_DEMO_SENT[child + '|' + month];
    } else if (pack.token) {
      try {
        const at = await sb('rpc/leo_confirm_mark_sent', { method: 'POST', body: JSON.stringify({ p_token: pack.token }) });
        pack.line_sent_at = at || pack.line_sent_at || new Date().toISOString();
      } catch (e) {
        pack.line_sent_at = pack.line_sent_at || new Date().toISOString();
        say('コピーしました。送信の記録ができませんでした。');
        const st0 = document.getElementById('jd_status');
        if (st0) st0.textContent = jdStatusLine(pack);
        if (b) { b.disabled = false; b.textContent = 'コピーしました'; }
        return;
      }
    }
    const st = document.getElementById('jd_status');
    if (st) st.textContent = jdStatusLine(pack);
    if (b) { b.disabled = false; b.textContent = 'コピーしました'; }
  } catch (e) {
    say(e.message || 'コピーできませんでした。');
    if (b) { b.disabled = false; b.textContent = 'コピー'; }
  }
}
LEO_VIEWS.jidobetsu = async function () {
  const demoPack = DEMO ? leoJidoDemo(JD_MONTH) : null;
  const pack = await leoLoadJissekiMonth(JD_MONTH, demoPack);
  let jippi = pack.jippi || [];
  let jippiDays = pack.jippiDays || [];
  let jippiMissing = false;
  if (!DEMO) {
    try { jippi = await sb(`leo_jippi?ym=eq.${JD_MONTH}&select=child,lunch,snack,burden,adjust_yen,adjust_note,pay_link,pay_link_amount,guardian,paid_at`) || []; }
    catch (e) { jippi = []; jippiMissing = true; }
    try { jippiDays = await sb(`leo_jippi_day?ym=eq.${JD_MONTH}&select=day,child,lunch,snack`) || []; }
    catch (e) { jippiDays = []; }
  }
  const names = leoJissekiChildren(JD_MONTH, pack.jis, pack.nk);
  if (DEMO && !JD_TOUCHED && !JD_CHILD) {
    const pref = names.find(n => leoMealNorm(n) === leoMealNorm('児童C'));
    if (pref) JD_CHILD = pref;
  }
  if (JD_CHILD && !names.some(n => leoMealNorm(n) === leoMealNorm(JD_CHILD))) JD_CHILD = '';
  const kinds = await leoChildKinds();
  const jippiRow = (jippi || []).find(r => r && leoMealNorm(r.child) === leoMealNorm(JD_CHILD));
  const sheet = JD_CHILD ? leoJidoBetsu(JD_CHILD, JD_MONTH, pack.jis, pack.nk, pack.meals, {
    burden: leoJidoBurden(jippi, JD_CHILD),
    jippiFound: !!jippiRow,
    jippiLunch: jippiRow ? jippiRow.lunch : null,
    jippiSnack: jippiRow ? jippiRow.snack : null,
    adjustYen: jippiRow ? jippiRow.adjust_yen : 0,
    jippiDays,
    tripOf(row) {
      const t = filingTripDrivers(row);
      return { pick: t.pick || '', drop: t.drop || '' };
    },
  }) : null;
  let confirmRows = null, confirmMissing = false;
  if (!JD_CHILD) {
    let links = [], confs = [];
    if (DEMO) {
      links = names.map((n, i) => ({ token: 'demo' + i, child: n, month: JD_MONTH }));
      const first = names[0];
      const second = names[1];
      confs = [];
      if (first) confs.push({ id: 1, token: 'demo0', confirm: '内容に相違ありません', comment: null, submitted_at: JD_MONTH + '-15T12:00:00+09:00' });
      if (second) confs.push({ id: 2, token: 'demo1', confirm: '相違があります', comment: '（見本）10/19(月)は欠席しました。あわせて送迎の記録もご確認ください。長い文でも折り返して読めるようにしています。', submitted_at: JD_MONTH + '-16T04:11:00+09:00' });
    } else {
      try {
        links = await sb(`leo_confirm_links?month=eq.${JD_MONTH}&select=token,child,month`) || [];
        confs = links.length ? await sb(`leo_confirmations?select=id,token,confirm,comment,submitted_at&token=in.(${links.map(l => l.token).join(',')})&order=id.desc`) || [] : [];
      } catch (e) {
        links = [];
        confs = [];
        confirmMissing = true;
      }
    }
    confirmRows = leoJidoConfirmRows(names, links, confs);
  }
  const html = leoJidoHtml({
    month: JD_MONTH, child: JD_CHILD, names, sheet, missing: pack.missing, jippiMissing,
    service: JD_CHILD ? leoJidoService(JD_CHILD, kinds, pack.nk) : '',
    dayLink: day => '#leo/nikki?day=' + encodeURIComponent(day),
    confirmRows, confirmMissing,
  });
  const hint = '';
  if (!JD_CHILD) return html + hint;
  let packLink;
  try { packLink = await jdConfirmPack(JD_CHILD, JD_MONTH); }
  catch (e) { packLink = { err: e.message || String(e) }; }
  if (packLink) { packLink.child = JD_CHILD; packLink.month = JD_MONTH; }
  let payRow = jippiRow ? Object.assign({}, jippiRow) : null;
  if (DEMO && payRow && JD_DEMO_PAY[JD_CHILD + '|' + JD_MONTH] && !leoJippiLinkOk(payRow)) {
    payRow.pay_link = 'https://square.link/u/demo';
    payRow.pay_link_amount = leoJippiAmt(payRow);
  }
  return html + hint + jdConfirmHtml(packLink, payRow);
};

// 保護者の実績確認：児童ごとのリンクを作ってコピー → 公式LINEで送る。確認済みかを一覧で見る
// 既定は前の月（実績の確認は翌月はじめに前月分を送るため。リンクも前月分で作っている）
let KK_MONTH = (() => { const t = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' }), y = +t.slice(0, 4), m = +t.slice(5, 7); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; })();
const KK_URL = t => location.origin + location.pathname.replace(/[^/]*$/, '') + 'kakunin.html?t=' + t;
const kkYen = n => Number(n || 0).toLocaleString('ja-JP') + '円';
function kkJippiHtml(found, lunch, snack, label) {
  if (found == null) return `<br><small>${label}：記録なし</small>`;
  const l = Number(lunch || 0), sn = Number(snack || 0);
  if (!found || (l <= 0 && sn <= 0)) return `<br><small>${label}：お昼代・おやつ代なし</small>`;
  return `<br><small>${label}：お昼 ${kkYen(l)}・おやつ ${kkYen(sn)}</small>`;
}
LEO_VIEWS.kakunin = async function () {
  if (!canManage()) return '<p>この画面は児発管・管理者・事務の方だけが使えます。</p>';
  let links, conf, jippi;
  if (DEMO) {
    links = [{ token: 'demo1', child: '児童A', month: KK_MONTH }, { token: 'demo2', child: '児童B', month: KK_MONTH }, { token: 'demo3', child: '児童C', month: KK_MONTH }];
    conf = [{ token: 'demo1', confirm: '内容に相違ありません', parent_name: '保護者A', comment: null, signature: 'x', submitted_at: new Date().toISOString(), jippi_found: true, jippi_lunch: 1200, jippi_snack: 400, jippi_burden: 4600 },
            { token: 'demo2', confirm: '相違があります', parent_name: '保護者B', comment: '（見本）6日は利用していません', signature: null, submitted_at: new Date().toISOString(), jippi_found: false, jippi_lunch: 0, jippi_snack: 0, jippi_burden: 0 }];
    jippi = [{ child: '児童A', lunch: 600, snack: 300, burden: 4600 }, { child: '児童C', lunch: 800, snack: 200, burden: 0 }];
  } else {
    links = await sb(`leo_confirm_links?month=eq.${KK_MONTH}&order=child`);
    conf = links.length ? await sb(`leo_confirmations?select=token,confirm,parent_name,comment,signature,submitted_at,jippi_found,jippi_lunch,jippi_snack,jippi_burden,jippi_adjust&token=in.(${links.map(l => l.token).join(',')})&order=id.desc`) : [];
    jippi = await sb(`leo_jippi?ym=eq.${KK_MONTH}&select=child,lunch,snack,burden,adjust_yen`);
  }
  const days = typeof jiDaysFor === 'function' ? jiDaysBy(await jiDaysFor(KK_MONTH)) : {};
  const last = {}; conf.forEach(c => { if (!last[c.token]) last[c.token] = c; });
  const now = {}; jippi.forEach(r => { now[r.child] = r; });
  const done = links.filter(l => last[l.token]).length;
  return `<h3>保護者の実績確認</h3>${demoNote()}
    <p class="note">児童ごとの専用リンクです（推測できない番号つき）。保護者には、その児童のその月のご利用実績と、あるときはお昼代・おやつ代だけが見えます。利用料の請求はこの画面では送りません。「コピー」して公式LINEで送ってください。</p>
    <p>対象月 <input type="month" value="${KK_MONTH}" style="width:auto" onchange="KK_MONTH=this.value;renderLeoView('kakunin')">
    <button style="width:auto" onclick="kkMake()">この月のリンクを作る</button></p>
    <p>確認済み <b>${done}</b> ／ ${links.length}人</p>` +
    (links.length ? `<table><tr><th>児童</th><th>確認</th><th>リンク</th></tr>${links.map(l => { const c = last[l.token];
      const money = c ? kkJippiHtml(c.jippi_found, c.jippi_lunch, c.jippi_snack, '確認したお昼・おやつ') : kkJippiHtml(!!now[l.child], now[l.child] && now[l.child].lunch, now[l.child] && now[l.child].snack, 'リンクに出るお昼・おやつ');
      const dh = now[l.child] && typeof jiDaysHtml === 'function' ? jiDaysHtml(days[l.child], now[l.child].lunch, now[l.child].snack) : '';
      return `<tr${c && c.confirm === '相違があります' ? ' style="background:#fdecec"' : ''}><td>${esc(l.child)}</td>
      <td>${c ? `${esc(c.confirm)}<br><small>${esc(c.parent_name)}・${new Date(c.submitted_at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}${c.signature ? '・署名あり' : ''}</small>${c.comment ? `<br><small>${esc(c.comment)}</small>` : ''}` : '<span style="color:#d33">未確認</span>'}${money}${dh}</td>
      <td><button style="width:auto;padding:6px 10px" onclick="kkCopy('${l.token}', this)">コピー</button><br><small><a href="${DEMO ? 'kakunin.html?demo=1' : esc(KK_URL(l.token))}" target="_blank" rel="noopener">保護者の画面を開く</a></small></td></tr>`; }).join('')}</table>`
      : '<p>この月のリンクはまだありません。「この月のリンクを作る」を押してください（実績・日誌に出てくる児童の分ができます）。</p>');
};
async function kkMake() {
  if (DEMO) { alert('見本モードなので作りません'); return; }
  try { const n = await sb('rpc/leo_confirm_make_links', { method: 'POST', body: JSON.stringify({ p_month: KK_MONTH }) }); alert(n + '人分のリンクを作りました'); renderLeoView('kakunin'); }
  catch (e) { alert(e.message); }
}
function kkCopy(t, b) {
  const u = DEMO ? KK_URL('').replace('t=', 'demo=1') : KK_URL(t);
  navigator.clipboard.writeText(u).then(() => { b.textContent = 'コピーしました'; }, () => prompt('このリンクをコピーしてください', u));
}

// ===== 職責（管理者／児発管／現場支援員／事務）・所属事業所 =====
let DUTY = '現場支援員';
let MY_OFFICE = '';
let NICCHU = false;
let IS_CHAIR = false;
let EXTRA_OFFICES = [];
const canManage = () => ROLE === '事務' || ['管理者', '児発管'].includes(DUTY);
let BILLING = false;
// 請求・上限管理の担当フラグ（role「事務」とは別。経理・口座・マイナンバーの権限は付かない）
const canSeikyu = () => canManage() || !!BILLING;
const isSeikyuClerk = () => !!BILLING && !canManage() && !IS_CHAIR && ROLE !== '事務';
const SEIKYU_PATHS = { leo: ['jogan', 'jogan_list', 'jogan_uke', 'jippi', 'seikyu'], kintoun: ['seikyu', 'jisseki'], chamu: ['billing'] };
function seikyuAllowedTile(o, t) {
  const href = String((t && t[2]) || ''), allow = o && SEIKYU_PATHS[o.id];
  return !!(allow && allow.some(sub => href === '#' + o.id + '/' + sub));
}
// 金斗雲・茶夢は請求に必要な画面だけ。レオの現場画面は従来どおり（所属職員のため）
function seikyuClerkBlocked(id, sub) {
  if (!isSeikyuClerk()) return false;
  if (id === 'kintoun') return true; // 請求はレオと茶夢だけ。金斗雲は会長が開く
  if (id !== 'chamu') return false; // レオは所属職員の画面を残す（管理画面は canManage で閉じる）
  const allow = SEIKYU_PATHS[id];
  const s = sub || '';
  if (!s) return false;
  return !allow.includes(s);
}
let MY_FULL_NAME = '';
const canLeoHomeTodo = () => canManage() || IS_CHAIR || ['安藤尚子', '加藤幸弘'].includes(MY_FULL_NAME);
function extraOfficeList(v) {
  const raw = Array.isArray(v) ? v : (typeof v === 'string' ? v.replace(/^\{|\}$/g, '').split(',') : []);
  return raw.map(s => String(s || '').trim().replace(/^"|"$/g, '')).filter(Boolean);
}
// トップの事業所タイル：事務・管理者・会長は全部、それ以外は所属＋兼務（extra_offices）＋（nicchuなら日中一時）
function visibleOffices() {
  if (typeof DEMO !== 'undefined' && DEMO) return C.offices;
  if (ROLE === '事務' || DUTY === '管理者' || IS_CHAIR) return C.offices;
  const names = new Set();
  if (MY_OFFICE) names.add(MY_OFFICE);
  if (NICCHU) names.add('日中一時支援');
  extraOfficeList(EXTRA_OFFICES).forEach(n => names.add(n));
  if (typeof canSeikyu === 'function' && canSeikyu()) { if (!isSeikyuClerk()) names.add('金斗雲'); names.add('茶夢'); }
  const list = C.offices.filter(o => names.has(o.name));
  return list.length ? list : C.offices.filter(o => o.name === MY_OFFICE);
}
function canOpenOffice(o) {
  if (!o) return false;
  if (typeof DEMO !== 'undefined' && DEMO) return true;
  if (ROLE === '事務' || DUTY === '管理者' || IS_CHAIR) return true;
  return visibleOffices().some(x => x.id === o.id);
}
async function loadDuty() {
  if (DEMO) {
    DUTY = new URLSearchParams(location.search).get('duty') || (ROLE === '事務' ? '管理者' : '現場支援員');
    MY_OFFICE = ''; NICCHU = false; IS_CHAIR = false; EXTRA_OFFICES = []; BILLING = false;
    MY_FULL_NAME = (new URLSearchParams(location.search).get('name') || '').replace(/[\s　]/g, '');
    return;
  }
  try {
    const p = await sb(leoMyProfileQ('duty,office,nicchu,is_chair,extra_offices,full_name,nikki_name,billing'));
    DUTY = p[0]?.duty || '現場支援員';
    MY_OFFICE = p[0]?.office || '';
    NICCHU = !!p[0]?.nicchu;
    IS_CHAIR = !!p[0]?.is_chair;
    EXTRA_OFFICES = extraOfficeList(p[0]?.extra_offices);
    BILLING = !!p[0]?.billing;
    MY_FULL_NAME = String(p[0]?.full_name || p[0]?.nikki_name || '').replace(/[\s　]/g, '');
  } catch (e) { }
}

// ===== ヒヤリハット（その事業所の全職員が見る・新着は未読表示） =====
// 事業所ごと（#leo/hiyari・#kintoun/hiyari・#chamu/hiyari）。表は hiyari 1つで office で分ける。見える範囲は RLS（所属・兼務の事業所と事務）
const HY_OFFICES = {
  leo: { office: 'レオ', back: 'レオ', services: ['放課後等デイサービス', '児童発達支援'], who: '関わった児童（イニシャルでも可）', place: '例：送迎車、公園、室内' },
  kintoun: { office: '金斗雲', back: '金斗雲', services: ['居宅介護（身体介護）', '居宅介護（家事援助）', '居宅介護（通院等介助）', '日中一時支援'], who: '関わった利用者', place: '例：利用者宅の浴室、玄関、通院先' },
  chamu: { office: '茶夢', back: '茶夢', services: ['生活介護'], who: '関わった利用者', place: '例：送迎車、作業室、食堂' } };
const HY_KINDS = ['転倒・転落・つまづき', '誤嚥・誤飲', '誤与薬', '無断外出', '行方不明', '暴力行為', '事業所の事故（火災等）', '交通事故', '権利侵害', 'その他'];
const HY_DEMO = [
  { id: 2, occurred_at: new Date().toISOString(), place: '送迎車', kind: '交通事故', child_label: '児童A', what: '（見本）発進時に児童がシートベルトを外していた', response: '停車して付け直した', prevention: '', status: '未確認', manager_comment: '' },
  { id: 1, occurred_at: new Date(Date.now() - 864e5).toISOString(), place: '公園', kind: '転倒・転落・つまづき', child_label: '児童B', what: '（見本）走っていて段差でつまづいた。けがなし', response: '様子を見た', prevention: '公園では段差の場所を先に伝える', status: '確認済', manager_comment: '全員に共有済み' } ];
const myUid = () => { try { return JSON.parse(atob(JSON.parse(localStorage.getItem('sess') || '{}').token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub; } catch (e) { return null; } };
const hyOid = oid => HY_OFFICES[oid] ? oid : 'leo';
const hySeenKey = (oid = 'leo') => 'hiyari_seen_' + (hyOid(oid) === 'leo' ? '' : hyOid(oid) + '_') + (JSON.parse(localStorage.getItem('sess') || '{}').email || 'demo');
// 事業所の画面には、その事業所の分だけ（会長・事務は RLS では全事業所見えるので、問い合わせと受け取った行の両方で絞る）
async function hyRows(oid = 'leo') { if (DEMO) return HY_DEMO; const of = HY_OFFICES[hyOid(oid)].office;
  return ((await sb(`hiyari?office=eq.${encodeURIComponent(of)}&order=id.desc&limit=100`)) || []).filter(r => r.office === of); }
async function myReads() { return DEMO ? [] : (await sb('hiyari_reads?select=hiyari_id,user_id')); }
async function hiyariUnread(oid = 'leo') { try { const [r, rd] = await Promise.all([hyRows(oid), myReads()]); if (DEMO) { const seen = +localStorage.getItem(hySeenKey(oid)) || 0; return r.filter(x => x.id > seen).length; }
  const me = myUid(); const mine = new Set(rd.filter(x => x.user_id === me).map(x => x.hiyari_id)); return r.filter(x => !mine.has(x.id)).length; } catch (e) { return 0; } }
// 「まだ読んでいない人」に出す職員：その事業所に所属か兼務（hy_in_office と同じ）で在籍中の現場の職員だけ。
// 事務・会長、名前が空の人、共有アカウントは出さない。レオは leoListedStaff（レオの職員でない人を外す）も通す
async function hyStaff(oid) {
  const of = HY_OFFICES[hyOid(oid)].office, e = encodeURIComponent(of);
  const rows = (await sb(`staff_profiles?active=eq.true&or=(office.eq.${e},extra_offices.cs.%7B${e}%7D)&select=user_id,nikki_name,full_name,office,extra_offices,role,is_chair`)) || [];
  const seen = new Set();
  return rows.filter(p => p && p.user_id && (p.office === of || (p.extra_offices || []).includes(of)) && !p.is_chair && p.role !== '事務')
    .map(p => ({ user_id: p.user_id, nikki_name: String(p.nikki_name || p.full_name || '').trim() }))
    .filter(p => p.nikki_name && !/共有/.test(p.nikki_name) && !(oid === 'leo' && typeof leoListedStaff === 'function' && !leoListedStaff(p.nikki_name)))
    .filter(p => !seen.has(p.user_id) && seen.add(p.user_id))
    .sort((a, b) => oid === 'leo' && typeof leoStaffRank === 'function'
      ? (leoStaffRank(a.nikki_name) - leoStaffRank(b.nikki_name) || a.nikki_name.localeCompare(b.nikki_name, 'ja'))
      : 0);
}
async function hyView(oid = 'leo') {
  oid = hyOid(oid); const H = HY_OFFICES[oid];
  const rows = await hyRows(oid); let seen = +localStorage.getItem(hySeenKey(oid)) || 0, unread = null, readers = {}, staff = [];
  if (DEMO) { if (rows.length) localStorage.setItem(hySeenKey(oid), Math.max(...rows.map(r => r.id))); }
  else { const me = myUid(), rd = await myReads();
    const mine = new Set(rd.filter(x => x.user_id === me).map(x => x.hiyari_id)); unread = new Set(rows.filter(r => !mine.has(r.id)).map(r => r.id));
    rd.forEach(x => (readers[x.hiyari_id] ||= new Set()).add(x.user_id));
    if (unread.size) sb('hiyari_reads?on_conflict=hiyari_id,user_id', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify([...unread].map(id => ({ hiyari_id: id }))) }).catch(() => {});
    if (canManage()) try { staff = await hyStaff(oid); } catch (e) { } }
  const isNew = r => unread ? unread.has(r.id) : r.id > seen;
  const notRead = r => staff.filter(p => !(readers[r.id] || new Set()).has(p.user_id)).map(p => p.nikki_name);
  const dt = d => new Date(d).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  // 2026-12-16：カードは「12月1日 16:15　場所　種類」「名前　サービス」の2行。その下は三角で開く
  const dtHy = d => { const o = {}; new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(d)).forEach(p => o[p.type] = p.value); return `${+o.month}月${+o.day}日 ${o.hour}:${o.minute}`; };
  const hyCss = `<style>
.hy-card .hy-l1,.hy-card .hy-l2{line-height:1.5;overflow-wrap:anywhere}
.hy-card .hy-l2{font-weight:400}
.hy-card details.hy-det{margin:4px 0 0}
.hy-card details.hy-det>summary{cursor:pointer;list-style:none;display:inline-flex;align-items:center;gap:6px;padding:2px 8px 2px 2px;color:#2f7350;font-size:inherit;user-select:none}
.hy-card details.hy-det>summary::-webkit-details-marker{display:none}
.hy-card details.hy-det>summary::before{content:'▶';font-size:.85em;display:inline-block;transition:transform .15s}
.hy-card details.hy-det[open]>summary::before{transform:rotate(90deg)}
.hy-card .hy-body,.hy-card .hy-body p,.hy-card .hy-body .note,.hy-card .hy-body label{font-size:1em!important;line-height:1.6}
.hy-card .hy-body p{margin:6px 0}
</style>`;
  return `<h3>ヒヤリハット（${esc(H.office)}）</h3>${oid === 'leo' ? hyCss : ''}${demoNote()}
    <details class="card" ${/new=1|from=line/.test(location.hash + location.search) ? "open" : ""}><summary><b>＋ 報告する</b></summary>
      <div class="rec"><label>いつ<input type="datetime-local" id="hy_at"></label>
      <label>どこで<input id="hy_place" placeholder="${esc(H.place)}"></label>
      <label>サービス<select id="hy_service">${H.services.map(k => `<option>${esc(k)}</option>`).join('')}</select></label>
      <label>種類<select id="hy_kind">${HY_KINDS.map(k => `<option>${k}</option>`).join('')}</select></label>
      <label>${esc(H.who)}<input id="hy_child" maxlength="40"></label>
      <label>何があったか（具体的に）<textarea id="hy_what" rows="4" placeholder="けがや事故につながりそうだったことを具体的に（軽微なことは不要）"></textarea></label>
      <label>その場でしたこと<textarea id="hy_resp" rows="2"></textarea></label>
      <label>次に起こさないための工夫（思いつけば）<textarea id="hy_prev" rows="2"></textarea></label>
      <button onclick="hySave('${oid}')">送る</button><div id="hy_msg"></div></div></details>
    ${oid === 'leo' ? rows.map(r => `<div class="card rec hy-card" style="${r.status === '未確認' ? 'border-left:6px solid #d33' : ''}">
      <div class="hy-l1">${isNew(r) ? '<span class="badge">新着</span> ' : ''}${[dtHy(r.occurred_at), esc(r.place || ''), esc(r.kind || '')].filter(Boolean).join('　')}</div>
      ${r.child_label || r.service ? `<div class="hy-l2">${[r.child_label ? esc(r.child_label) : '', r.service ? esc(r.service) : ''].filter(Boolean).join('　')}</div>` : ''}
      <details class="hy-det"><summary aria-label="くわしく見る"></summary><div class="hy-body">
      <p style="white-space:pre-wrap">${esc(r.what)}</p>${r.response ? `<p>その場の対応：${esc(r.response)}</p>` : ''}
      ${r.prevention ? `<p><b>再発防止：</b>${esc(r.prevention)}</p>` : ''}${r.manager_comment ? `<p>確認者より：${esc(r.manager_comment)}</p>` : ''}
      <p class="note">${r.source === 'LINE' ? 'LINEから・' : ''}${r.status}${staff.length ? (notRead(r).length ? '　まだ読んでいない人：' + notRead(r).map(esc).join('、') : '　全員読みました') : ''}</p>
      ${canManage() && r.status === '未確認' ? `<label>再発防止の改善策<textarea id="hp_${r.id}" rows="2">${esc(r.prevention || '')}</textarea></label>
        <label>ひとこと（全員に見えます）<input id="hc_${r.id}"></label><button onclick="hyCheck(${r.id}, '${oid}')">確認した</button>` : ''}</div></details></div>`).join('')
      : rows.map(r => `<div class="card rec" style="${r.status === '未確認' ? 'border-left:6px solid #d33' : ''}">
      ${isNew(r) ? '<span class="badge">新着</span> ' : ''}<b>${esc(r.kind)}</b>　${dt(r.occurred_at)}　${esc(r.place || '')}${r.child_label ? '　' + esc(r.child_label) : ''}${r.service ? `　<span class="note">${esc(r.service)}</span>` : ''}
      <p style="white-space:pre-wrap">${esc(r.what)}</p>${r.response ? `<p class="note">その場の対応：${esc(r.response)}</p>` : ''}
      ${r.prevention ? `<p><b>再発防止：</b>${esc(r.prevention)}</p>` : ''}${r.manager_comment ? `<p class="note">確認者より：${esc(r.manager_comment)}</p>` : ''}
      <p class="note">${r.source === 'LINE' ? 'LINEから・' : ''}${r.status}${staff.length ? (notRead(r).length ? '　まだ読んでいない人：' + notRead(r).map(esc).join('、') : '　全員読みました') : ''}</p>
      ${canManage() && r.status === '未確認' ? `<label>再発防止の改善策<textarea id="hp_${r.id}" rows="2">${esc(r.prevention || '')}</textarea></label>
        <label>ひとこと（全員に見えます）<input id="hc_${r.id}"></label><button onclick="hyCheck(${r.id}, '${oid}')">確認した</button>` : ''}</div>`).join('') || '<p>まだ報告はありません。</p>'}`;
}
LEO_VIEWS.hiyari = () => hyView('leo');
// 金斗雲・茶夢のヒヤリハット（#kintoun/hiyari・#chamu/hiyari）
async function renderHiyari(oid) {
  oid = hyOid(oid);
  if (oid === 'leo') return renderLeoView('hiyari');
  const o = C.offices.find(x => x.id === oid);
  if (o && typeof canOpenOffice === 'function' && !canOpenOffice(o)) { location.hash = ''; return; }
  const back = `<button class="back" onclick="location.hash='${oid}'">← ${esc(HY_OFFICES[oid].back)}へ</button>`;
  $('view').innerHTML = back + '<p>読み込み中…</p>';
  await loadDuty();
  try { $('view').innerHTML = back + await hyView(oid); }
  catch (e) { $('view').innerHTML = back + `<div class="card"><p>${esc(e.message || e)}</p></div>`; }
}
const hyReload = oid => hyOid(oid) === 'leo' ? renderLeoView('hiyari') : renderHiyari(oid);
async function hySave(oid = 'leo') {
  oid = hyOid(oid);
  const v = id => (document.getElementById(id) || { value: '' }).value.trim(), m = document.getElementById('hy_msg');
  if (!v('hy_at') || !v('hy_what')) { m.textContent = '「いつ」と「何があったか」は必ず書いてください。'; return; }
  if (DEMO) { m.textContent = '見本モードなので保存しません。'; return; }
  try { await sb('hiyari', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ office: HY_OFFICES[oid].office, occurred_at: new Date(v('hy_at')).toISOString(), place: v('hy_place'), kind: v('hy_kind'), child_label: v('hy_child'), what: v('hy_what'), response: v('hy_resp'), prevention: v('hy_prev'), service: v('hy_service'), source: /from=line/.test(location.hash + location.search) ? 'LINE' : 'ポータル' }) });
    hyReload(oid); } catch (e) { m.textContent = e.message; }
}
async function hyCheck(id, oid = 'leo') {
  if (DEMO) { alert('見本モードなので保存しません'); return; }
  const me = myUid();
  try { await sb(`hiyari?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: '確認済', prevention: document.getElementById('hp_' + id).value, manager_comment: document.getElementById('hc_' + id).value, checked_by: me, checked_at: new Date().toISOString() }) });
    hyReload(oid); } catch (e) { alert(e.message); }
}

// 今日やることの1行を、担当者別の依頼（staff_todo）の形にする。source_key で二重に出さない
let LEO_HOME_TODO = [];
function leoTodoItem(x) {
  const href = x[3], title = String(x[2]).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const kind = (href.match(/^#leo\/(\w+)/) || [])[1] || 'other';
  let key = 'leo:' + kind + ':open';
  if (x[5] && x[5].key) key = x[5].key;
  else if (kind === 'plan') key = 'leo:plan:' + title.split('さん　')[0].replace(/[\s　]/g, '');
  else if (kind === 'kakunin') key = 'leo:kakunin:' + today().slice(0, 7);
  else if (kind === 'edits') key = 'leo:edits:衝突';
  return { kind, key, title, link: href };
}
// 実績確認は翌月はじめに前月分を送る。今日やること・依頼は前月の未確認だけ出す（当月・先の月は出さない）
function leoYmShift(ym, d) {
  const [y, m] = String(ym || '').split('-').map(Number);
  const n = new Date(y, m - 1 + d, 1);
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`;
}
// 毎月、最初の平日から10日まで。前月分の締め依頼を出す窓。祝日はJSでは見ない（SQL側で見る）。
function leoCloseWindow(tday) {
  const day = String(tday || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const d = +day.slice(8, 10);
  if (d < 1 || d > 10) return false;
  const first = new Date(day.slice(0, 8) + '01T00:00:00+09:00');
  const dow = first.getDay();
  const start = dow === 6 ? 3 : dow === 0 ? 2 : 1;
  return d >= start;
}
function leoCloseDue(tday, dayNum) {
  return String(tday).slice(0, 8) + String(dayNum).padStart(2, '0');
}
function leoCloseItems(tday, manualUrl) {
  if (!leoCloseWindow(tday)) return [];
  const ym = leoYmShift(String(tday).slice(0, 7), -1);
  const mm = +ym.slice(5, 7);
  const base = manualUrl ? `手順書：${manualUrl}　終わったら「済」を押してください。` : '終わったら「済」を押してください。';
  return [
    { kind: 'close', key: 'leo:close:' + ym + ':nikki', title: mm + '月分の実績に漏れがないか確かめる', link: '#leo/check', due: leoCloseDue(tday, 3), note: base + '　自分の実績記録の表（#leo/jidobetsu）を仕上げたら、「月末チェック」を開いて要修正が0件か見ます。0件なら「済」です。' },
    { kind: 'close', key: 'leo:close:' + ym + ':kakunin', title: mm + '月分の実績確認を保護者に送る', link: '#leo/kakunin', due: leoCloseDue(tday, 5), note: base + '　児童別の実績記録（#leo/jidobetsu）の一番下の「コピー」を押すと、実績確認の文がコピーされ、「送りました（返事待ち）」になります。保護者が確認すると「確認済み」です。隣の「公式LINEを開く」から公式LINEに移り、貼って送ってください。お昼代・おやつ代は確認画面に出ます。利用料の請求は、上限管理のあとの別の依頼です。' },
    { kind: 'close', key: 'leo:close:' + ym + ':jippi', title: mm + '月分の実費を請求する（Squareのリンクと公式LINE）', link: '#leo/jippi', due: leoCloseDue(tday, 10), note: base + '　安藤さんの上限管理が終わってから送る。利用料実費請求（#leo/jippi）でリンクを作り、文面を公式LINEで送る。入金は「この月の入金を取り込む」。' },
  ];
}
function leoKakuninOpenCount(links, confs) {
  const done = new Set((confs || []).map(c => c && c.token).filter(Boolean));
  return (links || []).filter(l => l && l.token && !done.has(l.token)).length;
}
function leoKakuninHomeItems(tday, byMonth, demo) {
  if (demo) return [[1, '🖊️', '保護者の実績確認がまだ 1家庭（見本）', '#leo/kakunin', '公式LINEでリンクを送ったか確認']];
  const cur = String(tday || '').slice(0, 7);
  const prev = leoYmShift(cur, -1);
  const pack = (byMonth && byMonth[prev]) || {};
  const n = leoKakuninOpenCount(pack.links, pack.confs);
  if (n <= 0) return [];
  // 締めの窓（毎月最初の平日〜10日）は公式の締め依頼（leo:close:前月:kakunin）に任せる。当月・先の月は出さない
  if (leoCloseWindow(tday)) return [];
  const [yy, mm] = prev.split('-').map(Number);
  return [[1, '🖊️', `保護者の実績確認がまだ ${n}家庭（${yy}年${mm}月分）`, '#leo/kakunin', '公式LINEでリンクを送ったか確認', { key: 'leo:close:' + prev + ':kakunin' }]];
}
// 保護者アンケートの返事待ちは、リンクを送ってから7日たつまで担当者へ依頼に出さない（今日やることの表示はそのまま）
function leoSurveyWaitTooEarly(it) {
  const m = /保護者アンケートの返事待ち（(\d+)日経過）/.exec((it && it.title) || '');
  return !!m && Number(m[1]) < 7;
}
async function leoPublishTodos() {
  const m = document.getElementById('lt_pub');
  if (DEMO) { if (m) m.textContent = '見本モードなので出しません。'; return; }
  const items = LEO_HOME_TODO.filter(it => !leoSurveyWaitTooEarly(it)), held = LEO_HOME_TODO.length - items.length;
  const heldNote = held ? `（アンケートの返事待ち ${held}件は、送ってから7日たったら出します）` : '';
  if (!items.length) { if (m && held) m.textContent = '出すものはありません' + heldNote; return; }
  try { const r = await sb('rpc/leo_publish_home_todos', { method: 'POST', body: JSON.stringify({ p_items: items }) });
    const by = {}; r.forEach(x => { by[x.name] = (by[x.name] || 0) + 1; });
    const nNew = r.filter(x => x.action === '新規').length;
    if (m) m.textContent = `${r.length}件（新規 ${nNew}・更新 ${r.length - nNew}）：` + Object.entries(by).map(([k, v]) => `${k} ${v}件`).join('、') + heldNote;
    setTimeout(() => renderLeoView('home'), 1500);
  } catch (e) { if (m) m.textContent = e.message; }
}

// 受給者証の終わりの日。利用者情報の受給者証タブ（leo_children.contract_end＝有効期限／給付決定期間の終わり）。
// 支給決定の終わり（valid_to）と上限額管理の終わり（cap_to）は、列があるときだけ見る。無い列では問い合わせをやり直す。
const LEO_CERT_PERIODS = [['contract_end', '受給者証'], ['valid_to', '支給決定'], ['cap_to', '上限額管理']];
function leoAddDays(iso, n) {
  const t = new Date(String(iso).slice(0, 10) + 'T00:00:00+09:00');
  t.setTime(t.getTime() + n * 86400000);
  return t.toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' });
}
function leoDaySpan(fromIso, toIso) {
  const a = new Date(String(fromIso).slice(0, 10) + 'T00:00:00+09:00').getTime();
  const b = new Date(String(toIso).slice(0, 10) + 'T00:00:00+09:00').getTime();
  return Math.round((b - a) / 86400000);
}
function leoCertMd(iso, todayStr) {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  const ty = Number(String(todayStr).slice(0, 4));
  return (y === ty ? '' : y + '/') + m + '/' + d;
}
function leoCertDemoRows(todayStr) {
  return [
    { name: '児童A', contract_end: leoAddDays(todayStr, 3) },
    { name: '児童C', contract_end: leoAddDays(todayStr, -2) },
    { name: '児童B', contract_end: leoAddDays(todayStr, 1) },
    { name: '児童D', contract_end: leoAddDays(todayStr, 0) },
    { name: '児童E', contract_end: leoAddDays(todayStr, 21) },
  ];
}
async function leoCertRows() {
  if (typeof DEMO !== 'undefined' && DEMO) return leoCertDemoRows(today());
  try { return await sb('leo_children?select=name,contract_end,valid_to,cap_to&order=name'); }
  catch (e) {
    try { return await sb('leo_children?select=name,contract_end&order=name'); }
    catch (e2) { return []; }
  }
}
// 終わりの日が今日から7日以内、または過ぎている子。退所した子は出さない。日付を先に直すと、次に開いたとき消える。
function leoCertTodos(rows, leftIdx, todayStr) {
  const items = [];
  for (const r of rows || []) {
    const name = r && r.name;
    if (!name || String(name).startsWith('※')) continue;
    if (typeof leftDone === 'function' && leftDone(leftIdx, name, todayStr)) continue;
    for (const [field, label] of LEO_CERT_PERIODS) {
      const end = String(r[field] || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(end)) continue;
      const diff = leoDaySpan(todayStr, end);
      if (diff > 7) continue;
      const over = diff < 0;
      const md = leoCertMd(end, todayStr);
      const text = `${esc(name)}の${label}が ${md} で${over ? '切れています' : '切れます'}`;
      const title = over ? `<span style="color:#d33">${text}</span>` : text;
      const href = '#leo/userinfo?child=' + encodeURIComponent(name) + '&tab=jukyusha';
      const sub = `<a href="${href}">この子の利用者情報</a>　<a href="#leo/jukyusha">受給者証の入力</a>`;
      const key = 'leo:cert:' + String(name).replace(/[\s　]/g, '') + ':' + field;
      items.push({ p: over ? 0 : 1, diff, row: [over ? 0 : 1, '📄', title, href, sub, { key }] });
    }
  }
  items.sort((a, b) => a.p - b.p || a.diff - b.diff);
  return items.map(x => x.row);
}
function leoUserinfoFromHash() {
  const raw = String(location.hash || '').slice(1);
  const i = raw.indexOf('?');
  if (i < 0) return;
  const q = new URLSearchParams(raw.slice(i + 1));
  const child = q.get('child');
  if (!child) return;
  UI.sel = child;
  UI.adding = false;
  if (q.get('tab') === 'jukyusha') UI.tab = 'jukyusha';
  try { history.replaceState(null, '', location.pathname + location.search + '#leo/userinfo'); } catch (e) {}
}


function leoHashQuery() {
  const raw = String(location.hash || '').slice(1);
  const i = raw.indexOf('?');
  return i < 0 ? new URLSearchParams() : new URLSearchParams(raw.slice(i + 1));
}
function leoStripHashQuery(path) {
  try { history.replaceState(null, '', location.pathname + location.search + '#' + path); } catch (e) {}
}
function leoJissekiFromHash() {
  const q = leoHashQuery();
  const child = (q.get('child') || '').trim();
  const day = (q.get('day') || '').trim();
  if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) { JIS_MONTH = day.slice(0, 7); JIS_DAY = day; }
  if (child) JIS_CHILD = child;
  if (child || day) leoStripHashQuery('leo/jisseki');
}
function leoDiaryFromHash() {
  const q = leoHashQuery();
  const day = (q.get('day') || '').trim();
  if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) { DIA_DAY = day; leoStripHashQuery('leo/diary'); }
}
function leoShirushiFromHash() {
  const q = leoHashQuery();
  const day = (q.get('day') || '').trim();
  const child = (q.get('child') || '').trim();
  const mo = (q.get('month') || '').trim();
  if (mo && /^\d{4}-\d{2}$/.test(mo)) BILL_MONTH = mo;
  else if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) BILL_MONTH = day.slice(0, 7);
  window.LEO_SHIRUSHI_FOCUS = (day || child) ? { day, child } : null;
  if (day || child || mo) leoStripHashQuery('leo/shirushi');
}
function leoCheckFromHash() {
  const q = leoHashQuery();
  const mo = (q.get('month') || '').trim();
  if (mo && /^\d{4}-\d{2}$/.test(mo)) { CHECK_MONTH = mo; leoStripHashQuery('leo/check'); }
}
function leoNikkiFromHash() {
  const q = leoHashQuery();
  const day = (q.get('day') || '').trim();
  if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) {
    NK_DAY = (typeof today === 'function' && day === today()) ? null : day;
    leoStripHashQuery('leo/nikki');
  }
}
function leoJidoFromHash() {
  const q = leoHashQuery();
  const child = (q.get('child') || '').trim();
  const mo = (q.get('month') || '').trim();
  if (mo && /^\d{4}-\d{2}$/.test(mo)) JD_MONTH = mo;
  if (child) { JD_CHILD = child; JD_TOUCHED = true; }
  if (child || mo) leoStripHashQuery('leo/jidobetsu');
}
function leoFocusShirushi() {
  const f = window.LEO_SHIRUSHI_FOCUS;
  window.LEO_SHIRUSHI_FOCUS = null;
  if (!f) return;
  const recs = [...document.querySelectorAll('.rec[data-day]')];
  const el = recs.find(n => (!f.day || n.dataset.day === f.day) && (!f.child || (typeof sameChildName === 'function' ? sameChildName(n.dataset.child, f.child) : n.dataset.child === f.child)));
  if (!el) return;
  el.style.outline = '3px solid #B14A28';
  el.style.outlineOffset = '3px';
  try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
}

function leoPlanEditFromHash() {
  const raw = String(location.hash || '').slice(1);
  const i = raw.indexOf('?');
  if (i < 0) return '';
  const q = new URLSearchParams(raw.slice(i + 1));
  const edit = (q.get('edit') || '').trim();
  if (!edit) return '';
  try { history.replaceState(null, '', location.pathname + location.search + '#leo/plan'); } catch (e) {}
  return edit;
}

// ===== 児発管ホーム：今日やること（一画面に、やることだけ） =====
// 中村友香担当の「今日やること」も、加藤・安藤の同じ名前も、この画面（#leo/home）を開く。
LEO_VIEWS.home = async function () {
  // 今日やること（児発管）は管理する人だけ（会長・事務・管理者・児発管・安藤・加藤）。現場職員がURLで開いても中身は出さない
  if (!DEMO && !canLeoHomeTodo()) return '<h3>今日やること（児発管）</h3><p class="note">この画面は児発管・管理者・事務の人が使います。</p><p><a href="#leo">レオのホームへもどる</a></p>';
  const todo = [];
  // 1. 個別支援計画：個別支援計画（管理）と同じ進み具合。退所済み、次の計画が退所日よりあと、本案まで終わった子、急ぎでない子は出さない
  try {
    const [D0, LEFT] = await Promise.all([planData(), loadLeftIndex()]); const tday = today(), t = new Date(tday + 'T00:00:00+09:00');
    planHomeTodos(D0, LEFT, tday, t).forEach(item => todo.push(item));
  } catch (e) { }
  // 受給者証。児発管（中村 友香）が開く今日やることに出す。依頼を出す人だけの欄にはしない。
  try {
    const [rows, LEFT] = await Promise.all([leoCertRows(), loadLeftIndex()]);
    leoCertTodos(rows, LEFT, today()).forEach(item => todo.push(item));
  } catch (e) { }
  // 2. ヒヤリハット：確認がまだのもの
  try { const h = (await hyRows()).filter(r => r.status === '未確認'); if (h.length) todo.push([0, '⚠️', `ヒヤリハットの確認 ${h.length}件`, '#leo/hiyari', '読んで、再発防止の工夫を書いて「確認した」を押す']); } catch (e) { }
  // 3. 保護者の実績確認：前月の未確認だけ（当月・先の月は出さない）
  try {
    if (!DEMO) {
      const tday = today(), prev = leoYmShift(tday.slice(0, 7), -1), byMonth = {};
      const l = await sb(`leo_confirm_links?month=eq.${prev}&select=token`);
      const c = l.length ? await sb(`leo_confirmations?select=token&token=in.(${l.map(x => x.token).join(',')})`) : [];
      byMonth[prev] = { links: l, confs: c };
      leoKakuninHomeItems(tday, byMonth, false).forEach(item => todo.push(item));
    } else leoKakuninHomeItems(today(), {}, true).forEach(item => todo.push(item));
  } catch (e) { }
  // 4. 直した所の衝突（日誌に反映できなかったもの）
  try { if (canLeoHomeTodo()) { const e = DEMO ? DEMO_DATA.edits : await sb('leo_edits?status=eq.衝突&select=id'); const n = e.filter(x => !x.status || x.status === '衝突').length; if (n) todo.push([1, '🔧', `日誌の直しが反映できなかったもの ${n}件`, '#leo/edits', '日誌を見て、必要ならもう一度直す']); } } catch (e) { }
  todo.sort((a, b) => a[0] - b[0]);
  LEO_HOME_TODO = todo.map(leoTodoItem);
  let sent = {};
  try { if (!DEMO && canLeoHomeTodo()) (await sb('rpc/leo_home_todo_status', { method: 'POST', body: '{}' })).forEach(r => { sent[r.source_key] = r.name; }); } catch (e) { }
  const pub = canLeoHomeTodo() && todo.length ? `<p><button onclick="leoPublishTodos()" ${DEMO ? 'disabled title="見本モードでは出しません"' : ''}>📌 担当者別の依頼にする</button> <span id="lt_pub" class="note">児発管の分は児発管へ、前月の締め（日誌と実績・実費・保護者の実績確認）は中村友香さんへ「私への依頼」として出します。同じものは二重に出しません。</span></p>` : '';
  return `<h3>今日やること（児発管）</h3>${demoNote()}<p class="note">上から順に片づければ大丈夫です。終わったものは自動で消えます。</p>${pub}` +
    (todo.length ? todo.map(([p, i, t, href, sub], k) => { const who = sent[LEO_HOME_TODO[k].key]; const edge = p === 0 ? 'border-left:6px solid #d33' : 'border-left:6px solid #e6b800';
      const head = `<span style="font-size:22px">${i}</span> <b>${t}</b>${who ? `　<small class="badge">依頼済：${esc(who)}</small>` : ''}<br><small>${sub}</small>`;
      if (String(sub).includes('<a ')) return `<div class="card rec" style="display:block;${edge}">${head}</div>`;
      return `<a class="card rec" href="${href}" style="display:block;text-decoration:none;color:#222;${edge}">${head}</a>`; }).join('')
      : '<p>今日やることはありません。</p>') +
    `<p class="note">計画の記録は <a href="#leo/plan">個別支援計画</a>、型表と送迎の配慮は <a href="#leo/kata">送迎 型表</a>（現場もここから直せます）、児発管の入力は <a href="#leo/master">入力画面</a>、児童ごとの受給者証・送迎・連絡先は <a href="#leo/userinfo">利用者情報</a> から。</p>`;
};

async function leoRecordDay(day) {
  if (typeof DEMO !== 'undefined' && DEMO) return null;
  if (!day) return null;
  try { return await sb('rpc/leo_record_day', { method: 'POST', body: JSON.stringify({ p_day: day }) }); }
  catch (e) { return null; }
}
function leoDemoExtras(day) {
  const t = today();
  if (day !== t) return { log: null, meals: [] };
  return {
    log: { day: t, meal_menu: '（見本）白米、餃子、人参と玉葱のナムル、味噌汁', notes: '（見本）午後はホールで体を動かした。' },
    meals: [{ day: t, child: '児童A', meal: 'あり', snack: 'あり', snack_yen: 100, meal_note: '（見本）餃子の皮を6枚。白米は4分の3。', day_note: '' },
      { day: t, child: '児童B', meal: 'なし', snack: 'なし', snack_yen: null, meal_note: '', day_note: '' }],
  };
}
function leoDemoJisseki(month) {
  const t = today();
  const days = [0, -1, -3].map(n => addDays(t, n)).filter(d => d.slice(0, 7) === month);
  const jis = [], nk = [];
  const push = (day, src, status) => {
    jis.push({ day, child: src.child, status, start_time: status === '欠席' ? '' : (src.start_time || ''), end_time: status === '欠席' ? '' : (src.end_time || ''), source: 'ポータル' });
    nk.push({ ...src, day, kind: status === '欠席' ? '欠席' : '利用' });
  };
  if (days[0]) { push(days[0], DEMO_DATA.nikki[0], '出席'); push(days[0], DEMO_DATA.nikki[1], '出席'); }
  if (days[1]) {
    push(days[1], { child: '児童A', row_no: 20, start_time: '', end_time: '', meal: '', snack: '', pick_driver: '', drop_driver: '' }, '欠席');
    push(days[1], DEMO_DATA.nikki[2], '出席');
  }
  return { jis, nk };
}
async function leoLoadDayBundle(day) {
  if (DEMO) return { ...leoDemoExtras(day), missing: false };
  let log = [], meals = [], missing = false;
  try { log = await sb(`leo_day_log?day=eq.${day}&select=day,meal_menu,notes`); }
  catch (e) { missing = true; log = []; }
  const mealPack = await leoFetchMeals(`day=eq.${day}`);
  meals = mealPack.rows; missing = missing || mealPack.missing;
  return { log: (log && log[0]) || null, meals, missing, yen: mealPack.yen };
}
async function leoLoadMonthMeals(a, b) {
  const mealPack = await leoFetchMeals(`day=gte.${a}&day=lte.${b}`);
  return { rows: mealPack.rows, missing: mealPack.missing };
}
const LEO_MEAL_COLS = 'day,child,meal,snack,meal_note,day_note';
async function leoFetchMeals(filter) {
  if (typeof DEMO !== 'undefined' && DEMO) return { rows: [], missing: false, yen: true };
  try {
    const rows = await sb(`leo_meal_record?${filter}&select=${LEO_MEAL_COLS},snack_yen`);
    return { rows: rows || [], missing: false, yen: true };
  } catch (e) {
    try {
      const rows = await sb(`leo_meal_record?${filter}&select=${LEO_MEAL_COLS}`);
      return { rows: rows || [], missing: false, yen: false };
    } catch (e2) { return { rows: [], missing: true, yen: false }; }
  }
}
function leoMealSelect(field, value, extra) {
  const v = leoMealFlag(value);
  const opt = (val, label) => `<option value="${val}"${v === val ? ' selected' : ''}>${label}</option>`;
  const width = 'width:100%';
  return `<select data-kind="meal" data-f="${field}" ${extra || ''} style="${width}">${opt('', '未記入')}${opt('あり', 'あり')}${opt('なし', 'なし')}</select>`;
}
function leoSnackYenSync(sel) {
  const box = sel && sel.closest ? sel.closest('[data-meal-child]') : null;
  const yen = box && box.querySelector('[data-snack-yen]');
  if (!yen) return;
  const on = sel.value === 'あり';
  yen.hidden = !on;
  const input = yen.querySelector('input');
  if (input) input.disabled = !on;
}
function leoSnackYenShown(rec) {
  if (!rec || rec.snack_yen == null || rec.snack_yen === '') return '';
  const y = typeof leoSnackYenValue === 'function' ? leoSnackYenValue(rec.snack_yen) : { n: Number(rec.snack_yen) };
  return y && !y.empty && !y.bad ? String(y.n) : '';
}
function leoMealBox(child, rec, sheet, withDay, withNote, withYen) {
  const meal = leoMealPrefill(rec && rec.meal, sheet && sheet.meal);
  const snack = leoMealPrefill(rec && rec.snack, sheet && sheet.snack);
  const hint = [];
  const sheetBit = (label, raw) => {
    if (!raw) return;
    hint.push(leoMealFlag(raw) ? `シートの${label}列: ${raw}` : `シートの${label}列: ${raw}（金額なので提供の有無には入れません）`);
  };
  sheetBit('食事', sheet && sheet.meal);
  sheetBit('おやつ', sheet && sheet.snack);
  // 今日の日誌だけ内容欄を出さない（withNote=false）。保存時は欄が無いので meal_note を送らず、入っている内容は残す。
  const note = withNote === false ? '' : `<label>内容（何をどのくらい）<textarea data-kind="meal" data-f="meal_note" rows="3">${esc((rec && rec.meal_note) || '')}</textarea></label>`;
  const yenOn = snack === 'あり';
  const yen = withYen ? `<span data-snack-yen ${yenOn ? '' : 'hidden'}>　金額<input type="number" min="0" step="1" inputmode="numeric" data-kind="meal" data-f="snack_yen" value="${esc(leoSnackYenShown(rec))}" style="width:6em" ${yenOn ? '' : 'disabled'}>円</span>` : '';
  return `<div data-meal-child="${esc(child)}">
    <label>食事提供${leoMealSelect('meal', meal)}</label>
    ${note}
    <label>おやつ提供${leoMealSelect('snack', snack, withYen ? 'onchange="leoSnackYenSync(this)"' : '')}${yen}</label>
    ${withDay ? `<label>この日の記録<textarea data-kind="meal" data-f="day_note" rows="3">${esc((rec && rec.day_note) || '')}</textarea></label>` : ''}
    ${hint.length ? `<p class="note">${esc(hint.join(' ／ '))}</p>` : ''}
  </div>`;
}
function leoFoldOpen(key) {
  try { return localStorage.getItem(key) === '1'; }
  catch (e) { return false; }
}
// 土日・祝日（カレンダーで赤い日）は日付を赤で出す
function leoDayRed(day, text) {
  const d = new Date(String(day) + 'T00:00:00');
  const red = !isNaN(d) && (d.getDay() === 0 || d.getDay() === 6 || (typeof JP_HOLIDAYS !== 'undefined' && JP_HOLIDAYS.has(String(day))));
  return red ? `<span class="day-red" style="color:#d32f2f">${esc(text)}</span>` : esc(text);
}
function leoFoldBtn(key, id, labelHtml) {
  const open = leoFoldOpen(key);
  return `<button type="button" class="nk-fold" id="${id}_btn" aria-expanded="${open ? 'true' : 'false'}" aria-controls="${id}" onclick="leoFoldToggle('${key}','${id}')">${labelHtml}<span class="nk-fold-mark" id="${id}_mark" aria-hidden="true">${open ? '△' : '▽'}</span></button>`;
}
function leoFoldToggle(key, id) {
  const note = document.getElementById(id);
  const open = !!(note && note.hidden);
  try { localStorage.setItem(key, open ? '1' : '0'); } catch (e) {}
  if (note) note.hidden = !open;
  const mark = document.getElementById(id + '_mark');
  if (mark) mark.textContent = open ? '△' : '▽';
  const btn = document.getElementById(id + '_btn');
  if (btn && btn.setAttribute) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
}
function leoDayLogHtml(day, log, prefix, missing) {
  const title = `<b>総合日誌</b>　<small>${leoDayRed(day, fmtDay(day))}</small>`;
  const head = prefix === 'nk' ? leoFoldBtn('leo_nk_day_note_open', 'nk_daynote', title) : title;
  const dayOpen = prefix === 'nk' && leoFoldOpen('leo_nk_day_note_open');
  const body = `${missing ? '<p style="color:#c00">保存場所がまだありません（supabase/leo_meal_log.sql を実行してください）。</p>' : ''}
    <label>食事メニュー<textarea data-kind="day" id="${prefix}_menu" rows="3" maxlength="500">${esc((log && log.meal_menu) || '')}</textarea></label>
    <label>連絡・報告・備考<textarea data-kind="day" id="${prefix}_notes" rows="4" maxlength="4000">${esc((log && log.notes) || '')}</textarea></label>
    <button type="button" onclick="saveLeoDayLog('${day}','${prefix}')">総合日誌を保存</button><div id="${prefix}_daymsg"></div>`;
  if (prefix === 'nk') {
    return `<div class="card rec" id="${prefix}_day">${head}
    <div id="nk_daynote"${dayOpen ? '' : ' hidden'}>${body}</div></div>`;
  }
  return `<div class="card rec" id="${prefix}_day">${head}
    ${body}</div>`;
}
function leoReadMealBoxes(root) {
  return [...root.querySelectorAll('[data-meal-child]')].map(box => {
    const g = f => box.querySelector(`[data-f="${f}"]`);
    const row = { child: box.dataset.mealChild, meal: g('meal') ? g('meal').value : '', snack: g('snack') ? g('snack').value : '' };
    if (g('meal_note')) row.meal_note = g('meal_note').value;
    if (g('day_note')) row.day_note = g('day_note').value;
    if (g('snack_yen')) row.snack_yen = g('snack_yen').disabled ? '' : g('snack_yen').value;
    return row;
  });
}
async function leoUpsertMeals(day, forms) {
  const packed = forms.map(f => ({ child: f.child, ...leoMealBody(f) }));
  const err = packed.flatMap(p => p.err);
  if (err.length) return err;
  if (DEMO) return [];
  const author = await myName(), now = new Date().toISOString();
  await sb('leo_meal_record?on_conflict=day,child', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(packed.map(p => ({ day, child: p.child, ...p.body, author, updated_at: now }))) });
  return [];
}
async function saveLeoDayLog(day, prefix) {
  const m = document.getElementById(prefix + '_daymsg');
  const v = leoDayLogBody({ meal_menu: document.getElementById(prefix + '_menu').value, notes: document.getElementById(prefix + '_notes').value });
  if (v.err.length) { m.textContent = v.err[0]; return; }
  if (DEMO) { m.textContent = '見本モードなので保存しません。'; return; }
  try {
    const author = await myName();
    await sb('leo_day_log?on_conflict=day', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ day, ...v.body, author, updated_at: new Date().toISOString() }) });
    m.textContent = '総合日誌を保存しました。';
  } catch (e) { m.textContent = e.message; }
}
let LEO_SNACK_YEN = true;
let JIS_MONTH = today().slice(0, 7);
let JIS_CHILD = '';
let JIS_DAY = '';
let JIS_NAMES = [];
let JIS_FLASH = '';
function jisShift(delta) {
  const [y, m] = JIS_MONTH.split('-').map(Number);
  const n = new Date(y, m - 1 + delta, 1);
  JIS_MONTH = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`;
  JIS_DAY = '';
  renderLeoView('jisseki');
}
function jisPick(i) { JIS_CHILD = JIS_NAMES[i] || ''; JIS_DAY = ''; renderLeoView('jisseki'); }
function jisOpen(day) { JIS_DAY = day; renderLeoView('jisseki'); }
function jisBackKids() { JIS_CHILD = ''; JIS_DAY = ''; renderLeoView('jisseki'); }
function leoJisDayHtml(row) {
  const flash = JIS_FLASH; JIS_FLASH = '';
  const trip = row.trip || filingTripDrivers(row);
  const canTime = row.row_no != null && row.status !== '欠席' && row.kind !== '欠席';
  const times = canTime
    ? `<label>開始<input id="jis_start" data-old="${esc(row.start_time || '')}" value="${esc(row.start_time || '')}"></label><label>終了<input id="jis_end" data-old="${esc(row.end_time || '')}" value="${esc(row.end_time || '')}"></label>`
    : `<p>開始 ${esc(row.start_time || '—')}　終了 ${esc(row.end_time || '—')}</p>${row.status === '欠席' ? '' : '<p class="note">この日の日誌の行が無いので、時間はここでは直せません。</p>'}`;
  return `<div class="card rec" id="jis_day"><b>${esc(fmtDay(row.day))}</b> ${esc(row.status || '')} ${row.service ? esc(row.service) : ''}
    <p class="note">迎え ${esc(trip.pick || '—')}　送り ${esc(trip.drop || '—')}</p>
    ${times}
    ${row.activity ? `<details><summary>活動記録</summary><p style="white-space:pre-wrap">${esc(row.activity)}</p></details>` : ''}
    ${leoMealBox(JIS_CHILD, row, { meal: row.sheet_meal, snack: row.sheet_snack }, true)}
    <input type="hidden" id="jis_row" value="${row.row_no != null ? esc(row.row_no) : ''}">
    <button type="button" onclick="saveJisDay()">この日を保存</button><div id="jis_msg">${esc(flash)}</div>
    <p class="note"><a href="#leo/diary" onclick="DIA_DAY='${row.day}'">この日の日誌</a>${row.day === today() ? ' ／ <a href="#leo/nikki">今日の日誌</a>' : ''}</p></div>`;
}
async function saveJisDay() {
  const m = $('jis_msg'), box = document.getElementById('jis_day');
  const form = leoReadMealBoxes(box)[0];
  if (!form) { m.textContent = '記録が見つかりません。'; return; }
  const v = leoMealBody(form);
  if (v.err.length) { m.textContent = v.err[0]; return; }
  const start = document.getElementById('jis_start'), end = document.getElementById('jis_end');
  if (DEMO) { m.textContent = '見本モードなので保存しません。'; return; }
  try {
    if (start && (start.value !== start.dataset.old || end.value !== end.dataset.old)) {
      const rowNo = Number((document.getElementById('jis_row') || {}).value);
      if (rowNo) await sb('rpc/leo_nikki_apply', { method: 'POST', body: JSON.stringify({ p_day: JIS_DAY, p_row: rowNo, p_fields: { start_time: start.value.trim(), end_time: end.value.trim() } }) });
    }
    const err = await leoUpsertMeals(JIS_DAY, [form]);
    if (err.length) { m.textContent = err[0]; return; }
    JIS_FLASH = '保存しました。';
    renderLeoView('jisseki');
  } catch (e) { m.textContent = e.message; }
}
function leoDemoAbsFlags(day) {
  return [{ day, child: '児童D', absent_support: true, absent_note: '（見本）母より発熱の連絡。様子を聞き、次の利用日を確認した。' }];
}
function leoAbsFlag(flags, child) {
  const key = ldNN(child);
  return (flags || []).find(f => ldNN(f.child) === key) || {};
}
function leoAbsChoices(rows, kinds, left, day) {
  const absent = new Set((rows || []).filter(r => r && r.kind === '欠席').map(r => ldNN(r.child)));
  const names = [];
  const seen = new Set();
  const add = name => {
    const raw = String(name || '').trim();
    const key = ldNN(raw);
    if (!key || seen.has(key) || absent.has(key)) return;
    if (typeof leftPast === 'function' && leftPast(left || {}, raw, day)) return;
    seen.add(key);
    names.push(raw);
  };
  (kinds || []).forEach(k => add(k && k.name));
  (rows || []).forEach(r => { if (r && r.kind === '利用') add(r.child); });
  names.sort((a, b) => a.localeCompare(b, 'ja'));
  return names;
}
function leoNikkiFilledUse(row, actVal, mealRec) {
  const r = row || {};
  if (String(actVal == null ? (r.activity || '') : actVal).trim()) return true;
  for (const [f] of NIKKI_FIELDS) {
    if (f === 'activity') continue;
    if (String(r[f] == null ? '' : r[f]).trim()) return true;
  }
  const meal = leoMealPrefill(mealRec && mealRec.meal, r.meal);
  const snack = leoMealPrefill(mealRec && mealRec.snack, r.snack);
  if (meal || snack) return true;
  return mealRec != null && mealRec.snack_yen != null && String(mealRec.snack_yen).trim() !== '';
}
function leoNikkiFilledAbs(flag) {
  const f = flag || {};
  return !!(f.absent_support || String(f.absent_note || '').trim());
}
function leoNikkiKidBar(kids) {
  if (!kids || !kids.length) return '';
  const btns = kids.map((k, i) => {
    const on = i === 0;
    const abs = k.kind === '欠席';
    const fill = `<span class="nk-mark" data-nk-fill title="記入あり" hidden></span>`; // ●は出さない（れおさん指定 2026-11-16）
    return `<button type="button" class="nk-kid${on ? ' on' : ''}${abs ? ' abs' : ''}" role="tab" aria-selected="${on ? 'true' : 'false'}" data-nk-i="${i}" onclick="nikkiShowChild(${i})">${esc(k.child)}${abs ? '<small>欠席</small>' : ''}${fill}<span class="nk-mark" data-nk-dirty hidden title="未保存の修正">＊</span></button>`;
  }).join('');
  return `<div class="nk-kids" role="tablist" aria-label="今日の児童">${btns}</div>`;
}
function leoNikkiChildWrap(i, kind, child, inner) {
  const hide = i === 0 ? '' : ' hidden';
  return `<div class="nk-child" data-nk-i="${i}" data-nk-kind="${esc(kind)}" data-child="${esc(child)}"${hide} oninput="nikkiMarkDirty(this)" onchange="nikkiMarkDirty(this)">${inner}</div>`;
}
function nikkiShowChild(i) {
  const n = Number(i);
  if (!Number.isFinite(n)) return;
  const root = (typeof document !== 'undefined' && document.getElementById && document.getElementById('view')) || document;
  if (!root || typeof root.querySelectorAll !== 'function') return;
  root.querySelectorAll('.nk-child').forEach(el => {
    const on = Number(el.getAttribute('data-nk-i')) === n;
    if (on) el.removeAttribute('hidden');
    else el.setAttribute('hidden', '');
  });
  root.querySelectorAll('.nk-kids [data-nk-i]').forEach(el => {
    const on = Number(el.getAttribute('data-nk-i')) === n;
    if (el.classList && el.classList.toggle) el.classList.toggle('on', on);
    if (el.setAttribute) el.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}
function nikkiControlDirty(el) {
  if (!el || el.disabled) return false;
  const kind = el.dataset ? el.dataset.kind : '';
  if (kind === 'day') return false;
  if (el.type === 'checkbox') return !!el.checked !== !!el.defaultChecked;
  if (el.tagName === 'SELECT' && (kind === 'meal' || kind === 'abs')) {
    const d = [...el.options].find(o => o.defaultSelected) || el.options[0];
    return String(el.value || '') !== String(d ? d.value : '');
  }
  if (kind === 'meal' || kind === 'abs') {
    return String(el.value == null ? '' : el.value) !== String(el.defaultValue == null ? '' : el.defaultValue);
  }
  if (el.dataset && el.dataset.f && typeof nikkiEditValue === 'function') return !!nikkiEditValue(el.dataset.f, el.dataset.old, el.value);
  return false;
}
function nikkiCardDirty(card) {
  if (!card || typeof card.querySelectorAll !== 'function') return false;
  for (const el of card.querySelectorAll('input, textarea, select')) if (nikkiControlDirty(el)) return true;
  return false;
}
function nikkiMarkDirty(card) {
  if (!card || typeof document === 'undefined') return;
  const i = card.getAttribute ? card.getAttribute('data-nk-i') : '';
  const root = (document.getElementById && document.getElementById('view')) || document;
  if (!root || typeof root.querySelector !== 'function') return;
  const btn = root.querySelector('.nk-kids [data-nk-i="' + i + '"]');
  if (!btn || typeof btn.querySelector !== 'function') return;
  const mark = btn.querySelector('[data-nk-dirty]');
  if (mark) mark.hidden = !nikkiCardDirty(card);
}
// 欠席時対応は項目ごとに入れて、leo_day_flags.absent_note に「項目：値」の行でまとめて保存する（SQL不要）
const LEO_ABS_ITEMS = [
  ['contact', '連絡日', 'date'], ['plan', '利用予定日', 'date'],
  ['who', '連絡者', ['母', '父', '本人']], ['how', '連絡手段', ['電話', 'メール', '対面']],
  ['staff', '対応職員', 'staff'], ['reason', '欠席理由', 'text'],
  ['record', '対応記録', 'area'], ['next', '次回利用予定日', 'date'],
];
let LEO_ABS_STAFF = [];
function leoAbsParse(note) {
  const out = {};
  const labels = LEO_ABS_ITEMS.map(([, l]) => l).sort((x, y) => y.length - x.length);
  const text = String(note || '').replace(new RegExp('\\s*(?<!次回)(?=(' + labels.join('|') + ')[：:])', 'g'), '\n').replace(/^\n/, '');
  if (!text.trim()) return out;
  const byLabel = Object.fromEntries(LEO_ABS_ITEMS.map(([k, l]) => [l, k]));
  let last = null, hit = false;
  text.split('\n').forEach(line => {
    const m = line.match(/^([^：:]{2,8})[：:](.*)$/);
    if (m && byLabel[m[1].trim()]) { last = byLabel[m[1].trim()]; out[last] = m[2].trim(); hit = true; }
    else if (last === 'record') out.record += '\n' + line;
    else if (!hit) out.record = (out.record ? out.record + '\n' : '') + line;
  });
  if (!hit) out.record = text.trim();
  return out;
}
function leoAbsPack(v) {
  return LEO_ABS_ITEMS.filter(([k]) => String(v[k] || '').trim()).map(([k, l]) => `${l}：${String(v[k]).trim()}`).join('\n');
}
function leoAbsCardHtml(child, flag, withSave, day, staff) {
  const f = flag || {};
  const v = leoAbsParse(f.absent_note);
  if (!v.plan && day) v.plan = day;
  const rawNames = (staff && staff.length ? staff : LEO_ABS_STAFF) || [];
  const names = typeof leoSortStaffNames === 'function' ? leoSortStaffNames(rawNames) : rawNames;
  const sel = (k, list) => {
    const cur = v[k] || '';
    const all = cur && !list.includes(cur) ? [...list, cur] : list;
    return `<select data-kind="abs" data-af="${k}"><option value=""${cur ? '' : ' selected'}>選ぶ</option>${all.map(o => `<option value="${esc(o)}"${o === cur ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  };
  const item = ([k, l, t]) => {
    if (t === 'date') return `<label>${l}<input type="date" data-kind="abs" data-af="${k}" value="${esc(/^\d{4}-\d{2}-\d{2}$/.test(v[k] || '') ? v[k] : '')}"></label>`;
    if (t === 'staff') return `<label>${l}${sel(k, names)}</label>`;
    if (Array.isArray(t)) return `<label>${l}${sel(k, t)}</label>`;
    if (t === 'area') return `<label class="abs-wide">${l}<textarea data-kind="abs" data-af="${k}" rows="3" maxlength="280">${esc(v[k] || '')}</textarea></label>`;
    return `<label>${l}<input data-kind="abs" data-af="${k}" maxlength="60" value="${esc(v[k] || '')}"></label>`;
  };
  return `<div class="card rec" data-abs="1" data-child="${esc(child)}"><b>${esc(child)}</b> <span class="badge">欠席</span>
    <label class="abs-check"><input type="checkbox" data-kind="abs" data-k="absent_support"${f.absent_support ? ' checked' : ''}> 加算対応をした</label>
    <div class="abs-grid">${LEO_ABS_ITEMS.map(item).join('')}</div>
    ${withSave ? '<button type="button" onclick="saveAbsDiary(this)">保存</button><div class="abs_msg"></div>' : ''}</div>`;
}
function leoAbsAddHtml(prefix, day, names) {
  const opts = (names || []).map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
  const title = '<b>欠席（加算対応）を追加</b>';
  const explain = '来所の予定だった子が休むとき、ここに足します。日誌と実績に欠席として載ります。キャンセルはカレンダーで付けます（日誌と実績には出ません）。';
  const noteId = prefix + '_abs_note';
  // 今日の日誌だけ▽で畳む
  const head = prefix === 'nk'
    ? `<div>${leoFoldBtn('leo_kesseki_note_open', noteId, title)}</div>`
    : title;
  const noteOpen = prefix === 'nk' && leoFoldOpen('leo_kesseki_note_open');
  const fields = opts ? `<label>児童<select id="${prefix}_abs_child">${opts}</select></label>
      <label>連絡日<input type="date" id="${prefix}_abs_contact" value="${esc(day)}"></label>
      <label>欠席時対応（誰に連絡したか・何を話したか・次の利用）<textarea id="${prefix}_abs_text" rows="5" maxlength="500"></textarea></label>
      <button type="button" onclick="leoAddKesseki('${prefix}','${day}')">追加する</button>` : '<p>追加できる児童はいません。</p>';
  // 今日の日誌では、説明も入力欄も全部▽の中にしまう（普段は閉じたまま）
  const body = prefix === 'nk'
    ? `<div id="${noteId}"${noteOpen ? '' : ' hidden'}><p class="note">${explain}</p>${fields}</div>`
    : `<p class="note">${explain}</p>${fields}`;
  return `<div class="card" id="${prefix}_abs_add">${head}
    ${body}
    <div id="${prefix}_abs_msg"></div></div>`;
}
function leoReadAbs(root) {
  const scope = root || (typeof document !== 'undefined' ? document : null);
  if (!scope || typeof scope.querySelectorAll !== 'function') return [];
  const nodes = typeof scope.matches === 'function' && scope.matches('[data-abs="1"]') ? [scope] : [];
  scope.querySelectorAll('[data-abs="1"]').forEach(el => nodes.push(el));
  return nodes.map(el => {
    const box = el.querySelector('[data-k="absent_support"]');
    const note = el.querySelector('[data-k="absent_note"]');
    const parts = el.querySelectorAll('[data-af]');
    if (parts.length) {
      const v = {};
      parts.forEach(p => { v[p.getAttribute('data-af')] = p.value; });
      return { child: el.getAttribute('data-child') || '', absent_support: !!(box && box.checked), absent_note: leoAbsPack(v), core: String(v.record || '') + String(v.reason || '') };
    }
    return { child: el.getAttribute('data-child') || '', absent_support: !!(box && box.checked), absent_note: note ? note.value : '' };
  });
}
function leoAbsError(rows) {
  const bad = (rows || []).find(r => r.absent_support && !String(r.core != null ? r.core : (r.absent_note || '')).trim());
  return bad ? `${bad.child}さん：加算対応をしたときは、欠席理由か対応記録を書いてください。` : '';
}
async function leoSaveAbsFlags(day, rows) {
  if (!rows || !rows.length) return;
  const now = new Date().toISOString();
  await sb('leo_day_flags?on_conflict=day,child', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(rows.map(r => ({
      day,
      child: r.child,
      absent_support: !!r.absent_support,
      absent_note: (r.absent_note || '').trim() || null,
      updated_at: now,
    }))),
  });
}
async function saveAbsDiary(btn) {
  const card = btn && btn.closest ? btn.closest('[data-abs]') : null;
  const msg = card ? card.querySelector('.abs_msg') : null;
  const say = t => { if (msg) msg.textContent = t; };
  const rows = leoReadAbs(card || document);
  const err = leoAbsError(rows);
  if (err) { say(err); return; }
  if (!rows.length) { say('記録が見つかりません。'); return; }
  if (DEMO) { say('見本モードなので保存しません。'); return; }
  try {
    await leoSaveAbsFlags(DIA_DAY, rows);
    say('欠席時対応を保存しました。');
  } catch (e) { say(e.message); }
}
async function leoAddKesseki(prefix, day) {
  const m = document.getElementById(prefix + '_abs_msg');
  const childEl = document.getElementById(prefix + '_abs_child');
  const contactEl = document.getElementById(prefix + '_abs_contact');
  const child = childEl ? String(childEl.value || '').trim() : '';
  const contact = contactEl ? String(contactEl.value || '').trim() : '';
  const say = t => { if (m) m.textContent = t; };
  if (!child) { say('児童を選んでください。'); return; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(contact)) { say('連絡日を入れてください。'); return; }
  if (contact > day) { say('連絡日は、利用日より後にはできません。'); return; }
  if (DEMO) { say('見本モードなので追加しません。'); return; }
  try {
    await sb('rpc/leo_add_kesseki', { method: 'POST', body: JSON.stringify({ p_day: day, p_child: child, p_contact: contact }) });
    const textEl = document.getElementById(prefix + '_abs_text');
    const absNote = textEl ? String(textEl.value || '').trim() : '';
    if (absNote) await leoSaveAbsFlags(day, [{ child, absent_support: true, absent_note: absNote }]);
    if (prefix === 'dr') { DIA_DAY = day; await renderLeoView('diary'); }
    else await renderLeoView('nikki');
  } catch (e) { say(e.message); }
}
// 日誌（今日の画面）で開いている日。空なら今日。過去の日の活動記録も、ここで直接打って後から直せる。
let NK_DAY = null;
const nkDay = () => NK_DAY || today();
function nkGo(d) { NK_DAY = (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d < today()) ? d : null; renderLeoView('nikki'); }
function nkDayNav(day) {
  if (DEMO) return '';
  const t = today();
  return `<div class="nk-daynav"><button type="button" onclick="nkGo(addDays('${day}',-1))">← 前の日</button><button type="button" onclick="nkGo(null)">今日</button><button type="button" onclick="nkGo(addDays('${day}',1))"${day >= t ? ' disabled' : ''}>次の日 →</button><input type="date" value="${day}" max="${t}" onchange="nkGo(this.value)" aria-label="日付"></div>`;
}
async function saveNikki() {
  const view = document.getElementById('view');
  const absRows = leoReadAbs(view);
  const absErr = leoAbsError(absRows);
  if (absErr) { $('saved').textContent = absErr; return; }
  const by = {};
  let n = 0;
  for (const i of document.querySelectorAll('#view .rec input, #view .rec textarea, #view .rec select.nk-driver')) {
    if (i.dataset.kind === 'meal' || i.dataset.kind === 'day' || i.dataset.kind === 'abs') continue;
    if (!i.dataset.f) continue; // 車の欄は表示だけ（運転手から決まる）
    const edit = nikkiEditValue(i.dataset.f, i.dataset.old, i.value);
    if (!edit) continue;
    (by[i.dataset.row] || (by[i.dataset.row] = { _child: i.dataset.child || '' }))[i.dataset.f] = edit.new_value;
    i.dataset.old = edit.new_value;
    n += 1;
  }
  const mealForms = leoReadMealBoxes(document.getElementById('view') || document);
  if (typeof LEO_SNACK_YEN !== 'undefined' && LEO_SNACK_YEN === false) mealForms.forEach(f => { delete f.snack_yen; });
  const mealErr = mealForms.flatMap(f => leoMealBody(f).err);
  const rows = Object.entries(by);
  if (mealErr.length) { $('saved').textContent = mealErr[0]; return; }
  if (!rows.length && !mealForms.length && !absRows.length) { $('saved').textContent = '変更はありません。'; return; }
  if (DEMO) { $('saved').textContent = `見本モードなので保存しません（${n}件の修正）。`; return; }
  try {
    for (const [row, fields0] of rows) {
      const { _child, ...fields } = fields0;
      await sb('rpc/leo_nikki_apply', { method: 'POST', body: JSON.stringify({ p_day: nkDay(), p_row: Number(row), p_fields: fields, p_child: _child || null }) });
    }
    if (mealForms.length) {
      const err = await leoUpsertMeals(nkDay(), mealForms);
      if (err.length) { $('saved').textContent = err[0]; return; }
    }
    if (absRows.length) await leoSaveAbsFlags(nkDay(), absRows);
    const msg = rows.length ? `${rows.length}人分を日誌に保存し、実績へ転記しました。食事の記録も保存しました。` : (mealForms.length ? '食事の記録を保存しました。' : '');
    $('saved').textContent = msg + (absRows.length ? '欠席時対応を保存しました。' : '');
  } catch (e) { $('saved').textContent = e.message; }
}

async function renderLeoView(name) {
  if (typeof sgHubTakeView === 'function' && sgHubTakeView(name)) return;
  document.body.classList.toggle('wide-sheet', name === 'kata' || name === 'master' || name === 'kinmu' || name === 'monitoring' || name === 'jogan_uke' || name === 'jogan_list');
  document.body.classList.toggle('jd-on', name === 'jidobetsu');
  $('view').innerHTML = '<p>読み込み中…</p>';
  await loadDuty();
  try {
    if (name === 'jisseki') leoJissekiFromHash();
    if (name === 'diary') leoDiaryFromHash();
    if (name === 'shirushi') leoShirushiFromHash();
    if (name === 'check') leoCheckFromHash();
    if (name === 'nikki') leoNikkiFromHash();
    if (name === 'jidobetsu') leoJidoFromHash();
    const planEdit = name === 'plan' ? leoPlanEditFromHash() : '';
    $('view').innerHTML = `<button class="back" onclick="location.hash='leo'">← レオへ</button>` + await LEO_VIEWS[name]();
    if (name === 'shirushi') leoFocusShirushi();
    if (name === 'userinfo') await uiTnImgShow();
    if (name === 'sougei_staff' && typeof sspShowPhotos === 'function') await sspShowPhotos();
    if (name === 'master' || name === 'kata') { fitMasterSheet(); if (document.fonts) { document.fonts.ready.then(fitMasterSheet); document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', fitMasterSheet); } setTimeout(fitMasterSheet, 800); }
    if (planEdit && typeof trackEdit === 'function' && canManage()) {
      const det = document.querySelector('#plan_editor') && document.querySelector('details summary');
      // 管理表の行を直す欄を開いてから編集フォームを出す
      document.querySelectorAll('details').forEach(d => { if (/管理表の行を直す/.test((d.querySelector('summary') || {}).textContent || '')) d.open = true; });
      await trackEdit(planEdit);
      if (!document.getElementById('plan_editor') || !document.getElementById('plan_editor').innerHTML.trim()) {
        const pe = document.getElementById('plan_editor');
        if (pe) pe.innerHTML = `<div class="card"><p class="note">「${esc(planEdit)}」の管理表の行がありません。ポータルの管理表（leo_plan_track）に行がある児童だけ直せます。</p></div>`;
      }
    }
  }
  catch (e) { $('view').innerHTML = `<button class="back" onclick="location.hash='leo'">← レオへ</button><p>${esc(e.message)}</p>`; }
}

// ===== 請求の印（全職員）：欠席時対応・子育てサポート・学校休業日を日ごとに =====
const canBill = () => ROLE === '事務' || DUTY === '管理者';
const isTrip = d => !!d && !/送迎なし|保護者|なし/.test(d);
let BILL_MONTH = today().slice(0, 7);
const monthTabs = view => { const [y, m] = BILL_MONTH.split('-').map(Number), mk = (yy, mm) => `${yy + Math.floor((mm - 1) / 12)}-${String(((mm - 1) % 12 + 12) % 12 + 1).padStart(2, '0')}`;
  return `<p class="ptabs"><button onclick="BILL_MONTH='${mk(y, m - 1)}';renderLeoView('${view}')">← 前の月</button> <b>${y}年${m}月</b> <button onclick="BILL_MONTH='${mk(y, m + 1)}';renderLeoView('${view}')">次の月 →</button></p>`; };
const DEMO_BILL = {
  nikki: [['01', '児童A', '利用', '14:45', '17:00', '職員X', '職員Y'], ['02', '児童A', '欠席'], ['03', '児童C', '利用', '10:00', '13:00', '送迎なし', '送迎なし'], ['05', '児童A', '利用', '10:00', '15:30', '職員X', '']]
    .map(([d, c, k, s, e, p, q]) => ({ day: BILL_MONTH + '-' + d, child: c, kind: k, start_time: s, end_time: e, pick_driver: p, drop_driver: q })),
  flags: [{ day: BILL_MONTH + '-02', child: '児童A', absent_support: true, absent_note: '（見本）母より発熱の連絡。様子を聞き、次回の予定を確認', kosodate: false, holiday: false }],
  kids: [{ name: '児童A', kana: 'ｼﾞﾄﾞｳA', guardian_kana: 'ﾎｺﾞｼｬA', first_date: '2026-04-03', jukyusha_no: '9900000001', city_no: '999999', kind: '放デイ', cap_monthly: 4600, mushouka: false, contract_days: 23, contract_start: '2026-04-01' },
    { name: '児童C', kana: 'ｼﾞﾄﾞｳC', jukyusha_no: '9900000003', city_no: '999999', kind: '児発', cap_monthly: 4600, mushouka: true, contract_days: 10, contract_start: '2026-04-01' }],
};
async function billData() {
  if (DEMO) return { nikki: DEMO_BILL.nikki, flags: DEMO_BILL.flags };
  const [y, m] = BILL_MONTH.split('-').map(Number), last = new Date(y, m, 0).getDate(), a = BILL_MONTH + '-01', b = `${BILL_MONTH}-${last}`;
  const [nikki, flags, jis] = await Promise.all([sb(`leo_nikki?day=gte.${a}&day=lte.${b}&kind=in.(利用,欠席)&order=day,row_no&select=day,child,kind,service,start_time,end_time,pick_driver,drop_driver`),
    sb(`leo_day_flags?day=gte.${a}&day=lte.${b}`), sb(`leo_jisseki?day=gte.${a}&day=lte.${b}&select=day,child,start_time,end_time`)]);
  const jt = {}; jis.forEach(j => jt[j.day + j.child] = j);   // 時間は実績記録を優先（請求元）
  nikki.forEach(n => { const j = jt[n.day + n.child]; if (j && j.start_time) { n.start_time = j.start_time; n.end_time = j.end_time; } });
  return { nikki: nikki.filter(n => n.child), flags };
}
LEO_VIEWS.shirushi = async function () {
  const { nikki, flags } = await billData(), F = {}; flags.forEach(f => F[f.day + f.child] = f);
  return `<h3>請求の印（欠席時対応・子育てサポート）</h3>${demoNote()}${monthTabs('shirushi')}
    <p class="note">その日のうちに付けてください。<b>欠席時対応</b>＝お休みの連絡を受けて、様子を聞き・次の利用を相談した日（何を話したか必ず書く）。<b>子育てサポート</b>＝保護者が支援に参加・見学した日。<b>学校休業日</b>＝夏休みなど学校がない日（放デイ）。</p>` +
    (nikki.length ? nikki.map((n, i) => { const f = F[n.day + n.child] || {}, ab = n.kind === '欠席';
      return `<div class="card rec" data-i="${i}" data-day="${n.day}" data-child="${esc(n.child)}"><b>${fmtDay(n.day)} ${esc(n.child)}</b> ${ab ? '<span class="badge">欠席</span>' : esc((n.start_time || '') + '〜' + (n.end_time || ''))}<br>
        ${ab ? `<label><input type="checkbox" data-k="absent_support" ${f.absent_support ? 'checked' : ''}> 欠席時対応をした</label><input data-k="absent_note" placeholder="誰から・何を話したか" value="${esc(f.absent_note || '')}">`
          : `<label><input type="checkbox" data-k="kosodate" ${f.kosodate ? 'checked' : ''}> 子育てサポート（保護者が参加・見学）</label> <label><input type="checkbox" data-k="holiday" ${f.holiday ? 'checked' : ''}> 学校休業日</label>`}</div>`; }).join('') +
      '<button onclick="saveShirushi()">保存する</button><div id="sh_msg"></div>' : '<p>この月の日誌がまだありません。</p>');
};
async function saveShirushi() {
  const rows = [...document.querySelectorAll('.rec[data-day]')].map(el => { const g = k => el.querySelector(`[data-k=${k}]`);
    return { day: el.dataset.day, child: el.dataset.child, absent_support: !!g('absent_support')?.checked, absent_note: g('absent_note')?.value || null, kosodate: !!g('kosodate')?.checked, holiday: !!g('holiday')?.checked }; });
  const bad = rows.find(r => r.absent_support && !(r.absent_note || '').trim()); const m = $('sh_msg');
  if (bad) { m.textContent = `${bad.child}さん（${bad.day}）：欠席時対応は、話した内容を書いてください。`; return; }
  if (DEMO) { m.textContent = '見本モードなので保存しません。'; return; }
  try { await sb('leo_day_flags?on_conflict=day,child', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows) }); m.textContent = '保存しました。'; }
  catch (e) { m.textContent = e.message; }
}

// ===== 月末チェック：問題がある行だけを出す。要修正が0件なら依頼①は「済」 =====
let CHECK_MONTH = '';
function leoCheckMonth() {
  if (!/^\d{4}-\d{2}$/.test(CHECK_MONTH)) CHECK_MONTH = leoYmShift(today().slice(0, 7), -1);
  return CHECK_MONTH;
}
function leoCheckShift(d) {
  CHECK_MONTH = leoYmShift(leoCheckMonth(), d);
  renderLeoView('check');
}
function leoCheckNorm(s) {
  if (typeof canonChildName === 'function') return canonChildName(s);
  return String(s || '').replace(/\s+/g, ' ').trim();
}
function leoCheckSame(a, b) {
  if (typeof sameChildName === 'function') return sameChildName(a, b);
  return leoCheckNorm(a) === leoCheckNorm(b);
}
function leoCheckLeftPast(idx, name, day) {
  if (typeof leftPast === 'function') return leftPast(idx || {}, name, day);
  return false;
}
function leoCheckNoTrip(d) {
  const t = String(d || '').trim();
  if (!t) return false;
  return /送迎なし|保護者|徒歩|^なし$/.test(t);
}
function leoCheckHasDriver(d) {
  const t = String(d || '').trim();
  return !!(t && !leoCheckNoTrip(t));
}
function leoCheckClosed(events, day) {
  return (events || []).some(e => e && e.kind === '休所' && String(e.day).slice(0, 10) === day);
}
function leoCheckKids(e) {
  if (!e) return [];
  if (e.kids && e.kids.length) return e.kids.filter(Boolean);
  return e.child ? [e.child] : [];
}
function leoCheckHidden(e) {
  if (typeof leoCalHidden === 'function') return leoCalHidden(e);
  return !!(e && e.source === 'portal' && (e.title === 'カレンダーで削除' || e.note === 'カレンダーで削除'));
}

// 純関数。画面もテストも同じ規則を使う。名前は呼び出し側で出さない集計にも使える。
function leoBuildMonthCheck(pack) {
  const month = pack.month, a = pack.from, b = pack.to;
  const events = pack.events || [], nikki = pack.nikki || [], jis = pack.jisseki || [];
  const flags = pack.flags || [], kids = pack.kids || [], left = pack.left || {};
  const rows = [];
  const push = (sev, kind, day, child, reason, href, btn) => {
    rows.push({ sev, kind, day: day || '', child: child || '', reason, href, btn: btn || '直す' });
  };

  const useNikki = nikki.filter(n => n && n.child && (n.kind === '利用' || n.kind === '欠席') && !leoCheckLeftPast(left, n.child, n.day));
  const useJis = jis.filter(j => j && j.child && !leoCheckLeftPast(left, j.child, j.day));

  const recDays = new Map(); // key -> Set of days that have 利用 or 欠席 record
  const markRec = (child, day, kind) => {
    const k = leoCheckNorm(child);
    if (!k || !day) return;
    if (!recDays.has(k)) recDays.set(k, { name: child, days: new Set(), use: new Set(), abs: new Set() });
    const o = recDays.get(k);
    o.days.add(day);
    if (kind === '欠席') o.abs.add(day); else if (kind === '利用' || kind === '出席') o.use.add(day);
  };
  useNikki.forEach(n => markRec(n.child, String(n.day).slice(0, 10), n.kind));
  useJis.forEach(j => {
    const st = j.status === '欠席' ? '欠席' : (j.status === '出席' || j.start_time || j.end_time ? '出席' : (j.status || ''));
    if (st) markRec(j.child, String(j.day).slice(0, 10), st === '欠席' ? '欠席' : '利用');
  });
  const hasRec = (child, day) => {
    const o = recDays.get(leoCheckNorm(child));
    if (o && o.days.has(day)) return true;
    for (const [k, v] of recDays) if (leoCheckSame(k, child) && v.days.has(day)) return true;
    return false;
  };

  const planned = []; // {day, child, parent_drop, parent_pick}
  const yasumi = [];      // 欠席（欠席時対応加算）。日誌・実績が要る
  const yasumiOff = [];   // 型表やカレンダーの「休み」と「キャンセル」。日誌・実績は不要
  const pickEv = []; // {day, child, kind: 迎え|送り, staff}
  (events || []).forEach(e => {
    if (!e || leoCheckHidden(e)) return;
    const day = String(e.day || '').slice(0, 10);
    if (!day || day < a || day > b) return;
    if (e.kind === '利用' && e.child && !leoCheckLeftPast(left, e.child, day)) {
      planned.push({ day, child: e.child, parent_drop: !!e.parent_drop, parent_pick: !!e.parent_pick });
    } else if (e.kind === '休み' && e.child && !leoCheckLeftPast(left, e.child, day)) {
      const abs = typeof leoAbsLabel === 'function' ? leoAbsLabel(e) : '';
      if (abs === '欠席（欠席時対応加算）') yasumi.push({ day, child: e.child });
      else yasumiOff.push({ day, child: e.child });  // 型表・カレンダーの休みとキャンセルは日誌・実績を書かない
    } else if (e.kind === '迎え' || e.kind === '送り') {
      leoCheckKids(e).forEach(c => {
        if (c && !leoCheckLeftPast(left, c, day)) pickEv.push({ day, child: c, kind: e.kind, staff: e.staff, parent: e.kind === '迎え' ? !!e.parent_drop : !!e.parent_pick });
      });
    }
  });

  const shouldRecord = [];
  const seenPlan = new Set();
  const isYasumiOff = (child, day) => yasumiOff.some(p => p.day === day && leoCheckSame(p.child, child));
  const addShould = (child, day) => {
    if (leoCheckClosed(events, day) || leoCheckLeftPast(left, child, day) || isYasumiOff(child, day)) return;
    const k = day + '|' + leoCheckNorm(child);
    if (seenPlan.has(k)) return;
    seenPlan.add(k);
    shouldRecord.push({ child, day });
  };
  planned.forEach(p => addShould(p.child, p.day));
  yasumi.forEach(p => addShould(p.child, p.day));
  shouldRecord.forEach(p => {
    if (!hasRec(p.child, p.day)) {
      push('注意', 'no_record', p.day, p.child, 'カレンダーには予定がありますが、日誌も実績もありません（カレンダーの消し忘れのことがあります）', '#leo/diary?day=' + encodeURIComponent(p.day), '日誌を開く');
    }
  });

  // 開始・終了が空（出席）。同じ子・同じ日は1件
  const timeSeen = new Set();
  const timeOf = (child, day) => {
    const j = useJis.find(x => String(x.day).slice(0, 10) === day && leoCheckSame(x.child, child));
    const n = useNikki.find(x => String(x.day).slice(0, 10) === day && leoCheckSame(x.child, child) && x.kind === '利用');
    return {
      start: String((j && j.start_time) || (n && n.start_time) || '').trim(),
      end: String((j && j.end_time) || (n && n.end_time) || '').trim(),
      attend: !!(n || (j && j.status === '出席'))
    };
  };
  const attendDays = [];
  useNikki.filter(n => n.kind === '利用').forEach(n => attendDays.push({ child: n.child, day: String(n.day).slice(0, 10) }));
  useJis.filter(j => j.status === '出席').forEach(j => attendDays.push({ child: j.child, day: String(j.day).slice(0, 10) }));
  attendDays.forEach(p => {
    const k = p.day + '|' + leoCheckNorm(p.child);
    if (timeSeen.has(k)) return;
    timeSeen.add(k);
    const t = timeOf(p.child, p.day);
    if (!t.attend) return;
    if (!t.start || !t.end) {
      push('要修正', 'no_time', p.day, p.child, '出席なのに、開始または終了が空です',
        '#leo/nikki?day=' + encodeURIComponent(p.day), '日誌を開く');
    }
  });

  // 送迎なのに運転手が空
  const tripSeen = new Set();
  const plannedUse = (child, day) => planned.find(p => p.day === day && leoCheckSame(p.child, child));
  const rideEv = (child, day, kind) => pickEv.find(p => p.day === day && p.kind === kind && leoCheckSame(p.child, child));
  attendDays.forEach(p => {
    const k = p.day + '|' + leoCheckNorm(p.child);
    if (tripSeen.has(k)) return;
    tripSeen.add(k);
    const n = useNikki.find(x => String(x.day).slice(0, 10) === p.day && leoCheckSame(x.child, p.child) && x.kind === '利用') || {};
    const pl = plannedUse(p.child, p.day);
    const miss = [];
    const expectPick = (pl && !pl.parent_drop) || !!rideEv(p.child, p.day, '迎え') || !!(n.pick_time || n.pick_place);
    const expectDrop = (pl && !pl.parent_pick) || !!rideEv(p.child, p.day, '送り') || !!(n.drop_time || n.drop_place);
    if (expectPick && !leoCheckHasDriver(n.pick_driver) && !leoCheckNoTrip(n.pick_driver)) miss.push('迎え');
    if (expectDrop && !leoCheckHasDriver(n.drop_driver) && !leoCheckNoTrip(n.drop_driver)) miss.push('送り');
    if (miss.length) {
      push('要修正', 'no_driver', p.day, p.child, miss.join('と') + 'の送迎なのに、運転手が空です',
        '#leo/diary?day=' + encodeURIComponent(p.day), '日誌を開く');
    }
  });

  // 欠席時対応なのに内容が空
  flags.forEach(f => {
    if (!f || !f.absent_support) return;
    const day = String(f.day || '').slice(0, 10);
    if (!day || day < a || day > b) return;
    if (leoCheckLeftPast(left, f.child, day)) return;
    if (String(f.absent_note || '').trim()) return;
    push('要修正', 'no_note', day, f.child, '「欠席時対応をした」なのに、話した内容が空です',
      '#leo/shirushi?month=' + encodeURIComponent(month) + '&day=' + encodeURIComponent(day) + '&child=' + encodeURIComponent(f.child),
      '請求の印を開く');
  });

  // 同じ子が同じ日に利用が二重
  const dupMap = new Map();
  useNikki.filter(n => n.kind === '利用').forEach(n => {
    const day = String(n.day).slice(0, 10);
    const key = day + '|' + leoCheckNorm(n.child);
    if (!dupMap.has(key)) dupMap.set(key, { child: n.child, day, n: 0 });
    dupMap.get(key).n += 1;
  });
  [...dupMap.values()].filter(x => x.n > 1).forEach(x => {
    push('要修正', 'dup', x.day, x.child, '同じ日の利用が' + x.n + '件あります',
      '#leo/diary?day=' + encodeURIComponent(x.day), '日誌を開く');
  });

  // 注意：支給量超過（児童ごと1件）
  kids.forEach(k => {
    if (!k || !k.name || !k.contract_days) return;
    if (typeof leftBefore === 'function' && leftBefore(left, k.name, a)) return;
    const o = [...recDays.values()].find(v => leoCheckSame(v.name, k.name)) || recDays.get(leoCheckNorm(k.name));
    const use = o ? o.use.size : 0;
    if (use > Number(k.contract_days)) {
      push('注意', 'over_days', '', k.name, '利用が' + use + '日で、支給量（' + k.contract_days + '日）を超えています',
        '#leo/jidobetsu?child=' + encodeURIComponent(k.name) + (month ? '&month=' + encodeURIComponent(month) : ''), '日数を見る');
    }
  });

  // 注意：予定にない実績（出席）
  const unplanSeen = new Set();
  attendDays.forEach(p => {
    const k = p.day + '|' + leoCheckNorm(p.child);
    if (unplanSeen.has(k)) return;
    unplanSeen.add(k);
    const hasPlan = planned.some(x => x.day === p.day && leoCheckSame(x.child, p.child));
    if (!hasPlan) {
      push('注意', 'unplanned', p.day, p.child, '予定にない実績があります（飛び入りのことがあります）',
        '#leo/jidobetsu?child=' + encodeURIComponent(p.child) + (p.day ? '&month=' + encodeURIComponent(p.day.slice(0, 7)) : ''), '表を見る');
    }
  });

  // 注意：欠席なのに印がない
  const absSeen = new Set();
  const isAbs = (child, day) => {
    if (useNikki.some(n => n.kind === '欠席' && String(n.day).slice(0, 10) === day && leoCheckSame(n.child, child))) return true;
    return useJis.some(j => j.status === '欠席' && String(j.day).slice(0, 10) === day && leoCheckSame(j.child, child));
  };
  [...useNikki.filter(n => n.kind === '欠席'), ...useJis.filter(j => j.status === '欠席')].forEach(r => {
    const day = String(r.day).slice(0, 10), child = r.child;
    const k = day + '|' + leoCheckNorm(child);
    if (absSeen.has(k) || !isAbs(child, day)) return;
    absSeen.add(k);
    const f = flags.find(x => String(x.day).slice(0, 10) === day && leoCheckSame(x.child, child));
    if (f && f.absent_support) return;
    push('注意', 'no_flag', day, child, '欠席ですが、欠席時対応の印がありません',
      '#leo/shirushi?month=' + encodeURIComponent(month) + '&day=' + encodeURIComponent(day) + '&child=' + encodeURIComponent(child),
      '請求の印を開く');
  });

  // 齊藤さん向け：契約・受給者証の期限（月末時点で切れているもの）
  kids.forEach(k => {
    if (!k || !k.name || !k.contract_end) return;
    if (typeof leftBefore === 'function' && leftBefore(left, k.name, a)) return;
    const end = String(k.contract_end).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(end)) return;
    if (end >= a) return; // この月の開始時点でまだ有効（月中に切れる分は「この月で切れる」として出す）
    // 上は「開始時点で期限切れ」。月中に切れる（a <= end < b ではなく end < b かつ end < last day?）
  });
  kids.forEach(k => {
    if (!k || !k.name || !k.contract_end) return;
    if (typeof leftBefore === 'function' && leftBefore(left, k.name, a)) return;
    const end = String(k.contract_end).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(end)) return;
    if (end >= b) return; // 月末時点でまだ有効
    const reason = end < a
      ? '受給者証または契約の期限（' + end.replace(/-/g, '/') + '）が、この月の前に切れています'
      : '受給者証または契約の期限（' + end.replace(/-/g, '/') + '）が、この月のうちに切れています';
    push('会長', 'expired', end, k.name, reason,
      '#leo/userinfo?child=' + encodeURIComponent(k.name) + '&tab=jukyusha', '利用者情報を開く');
  });

  const order = { 要修正: 0, 注意: 1, 会長: 2 };
  rows.sort((x, y) => (order[x.sev] - order[y.sev]) || String(x.day).localeCompare(y.day) || String(x.child).localeCompare(y.child) || String(x.kind).localeCompare(y.kind));
  const count = sev => rows.filter(r => r.sev === sev).length;
  return { month, rows, fix: count('要修正'), warn: count('注意'), chair: count('会長') };
}

function leoDemoCheckPack(month) {
  const d = n => month + '-' + String(n).padStart(2, '0');
  const ev = [
    { day: d(4), kind: '利用', child: '児童A', start_time: '14:45', end_time: '17:00', source: 'portal' },
    { day: d(8), kind: '利用', child: '児童B', start_time: '10:00', end_time: '13:00', source: 'portal' },
    { day: d(12), kind: '利用', child: '児童A', start_time: '14:45', end_time: '17:00', source: 'portal' },
    { day: d(12), kind: '休み', child: '児童A', source: 'portal' },
    { day: d(15), kind: '利用', child: '児童D', start_time: '10:00', end_time: '13:00', source: 'portal' },
    { day: d(16), kind: '利用', child: '児童E', start_time: '14:45', end_time: '17:00', parent_drop: false, parent_pick: false, source: 'portal' },
    { day: d(16), kind: '迎え', child: '児童E', kids: ['児童E'], staff: '', source: 'portal' },
    { day: d(20), kind: '休み', child: '児童G', title: '児童G　休み', source: 'kata' },
    { day: d(26), kind: '休み', child: '児童H', title: 'キャンセル', note: '連絡日:2026-11-18\n区分:キャンセル', source: 'portal' },
    { day: d(26), kind: '利用', child: '児童H', title: 'カレンダーで削除', note: 'カレンダーで削除', source: 'portal' },
  ];
  // 児童C は支給量超過用に11日出席（予定あり）
  for (const n of [2, 3, 5, 6, 9, 10, 11, 13, 17, 18, 19]) ev.push({ day: d(n), kind: '利用', child: '児童C', start_time: '10:00', end_time: '13:00', source: 'portal' });
  const nk = [
    { day: d(8), child: '児童B', kind: '利用', start_time: '', end_time: '', pick_driver: '職員X', drop_driver: '保護者' },
    { day: d(9), child: '児童B', kind: '欠席' },
    { day: d(12), child: '児童A', kind: '欠席' },
    { day: d(15), child: '児童D', kind: '利用', start_time: '10:00', end_time: '13:00', pick_driver: '送迎なし', drop_driver: '送迎なし', row_no: 1 },
    { day: d(15), child: '児童D', kind: '利用', start_time: '10:00', end_time: '13:00', pick_driver: '送迎なし', drop_driver: '送迎なし', row_no: 2 },
    { day: d(16), child: '児童E', kind: '利用', start_time: '14:45', end_time: '17:00', pick_driver: '', drop_driver: '', pick_time: '14:20', pick_place: '自宅' },
    { day: d(20), child: '児童A', kind: '利用', start_time: '15:00', end_time: '17:30', pick_driver: '保護者', drop_driver: '保護者' },
  ];
  for (const n of [2, 3, 5, 6, 9, 10, 11, 13, 17, 18, 19]) nk.push({ day: d(n), child: '児童C', kind: '利用', start_time: '10:00', end_time: '13:00', pick_driver: '職員X', drop_driver: '職員Y' });
  const jis = nk.filter(n => n.kind === '利用' || n.kind === '欠席').map(n => ({ day: n.day, child: n.child, status: n.kind === '欠席' ? '欠席' : '出席', start_time: n.start_time || '', end_time: n.end_time || '' }));
  // 二重の2行目は実績には1人1日しかない
  const jisUniq = [];
  const js = new Set();
  jis.forEach(j => { const k = j.day + j.child; if (js.has(k)) return; js.add(k); jisUniq.push(j); });
  const flags = [
    { day: d(12), child: '児童A', absent_support: true, absent_note: '' },
  ];
  const kids = [
    { name: '児童A', contract_days: 23, contract_end: null },
    { name: '児童B', contract_days: 23, contract_end: null },
    { name: '児童C', contract_days: 10, contract_end: month + '-15' },
    { name: '児童D', contract_days: 23, contract_end: null },
    { name: '児童E', contract_days: 23, contract_end: null },
    { name: '児童F', contract_days: 23, contract_end: '2026-10-31' },
  ];
  return { month, from: month + '-01', to: month + '-30', events: ev, nikki: nk, jisseki: jisUniq, flags, kids, left: {} };
}

async function leoLoadCheckPack(month) {
  const [y, m] = month.split('-').map(Number), last = new Date(y, m, 0).getDate();
  const a = month + '-01', b = month + '-' + String(last).padStart(2, '0');
  if (DEMO) {
    const pack = leoDemoCheckPack(month);
    pack.from = a; pack.to = b;
    return pack;
  }
  const [events, nikki, jisseki, flags, kids, leftIdx] = await Promise.all([
    sb(`leo_events?day=gte.${a}&day=lte.${b}&kind=in.(利用,休み,迎え,送り,休所)&select=day,kind,child,kids,staff,parent_drop,parent_pick,start_time,end_time,source,title,note&order=day`).catch(() => []),
    sb(`leo_nikki?day=gte.${a}&day=lte.${b}&kind=in.(利用,欠席)&select=day,row_no,child,kind,start_time,end_time,pick_driver,drop_driver,pick_time,drop_time,pick_place,drop_place&order=day,row_no`).catch(() => []),
    sb(`leo_jisseki?day=gte.${a}&day=lte.${b}&select=day,child,status,start_time,end_time&order=day,child`).catch(() => []),
    sb(`leo_day_flags?day=gte.${a}&day=lte.${b}&select=day,child,absent_support,absent_note`).catch(() => []),
    sb('leo_children?select=name,contract_days,contract_end,contract_start').catch(() => []),
    loadLeftIndex()
  ]);
  return { month, from: a, to: b, events: events || [], nikki: nikki || [], jisseki: jisseki || [], flags: flags || [], kids: kids || [], left: leftIdx || {} };
}

function leoCheckCanSeeChair() {
  return !!(typeof IS_CHAIR !== 'undefined' && IS_CHAIR) || (typeof DUTY !== 'undefined' && DUTY === '管理者') || (typeof ROLE !== 'undefined' && ROLE === '事務');
}

function leoCheckRowHtml(r) {
  const warn = r.sev === '注意' || r.sev === '会長';
  const tagc = warn ? '#a06e28' : '#B14A28';
  const tagbg = warn ? '#fcf3dc' : '#fcece6';
  const tag = r.sev === '会長' ? '会長へ' : r.sev;
  const when = r.day ? (typeof fmtDay === 'function' ? fmtDay(r.day) : r.day) : '月全体';
  const who = r.child ? esc(r.child) : '';
  return `<div class="card" style="display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;margin:10px 0;background:#fffdf8">
    <span style="display:inline-block;min-width:4.5em;text-align:center;padding:4px 8px;border-radius:8px;background:${tagbg};color:${tagc};font-weight:bold">${tag}</span>
    <div style="flex:1;min-width:12em"><b>${esc(when)}${who ? '　' + who : ''}</b><br><small>${esc(r.reason)}</small></div>
    <a class="chk-fix" href="${esc(r.href)}" style="display:inline-block;background:#2e6b4f;color:#fff;text-decoration:none;padding:8px 14px;border-radius:10px">${esc(r.btn)}</a>
  </div>`;
}

LEO_VIEWS.check = async function () {
  const month = leoCheckMonth();
  const pack = await leoLoadCheckPack(month);
  const res = leoBuildMonthCheck(pack);
  const show = res.rows.filter(r => r.sev !== '会長' || leoCheckCanSeeChair());
  const [y, m] = month.split('-').map(Number);
  const fix = res.fix;
  const done = fix === 0;
  const chip = done
    ? `<span style="display:inline-block;background:#2e6b4f;color:#fff;border-radius:999px;padding:4px 14px;font-weight:bold;margin-left:10px">要修正　0件</span>`
    : `<span style="display:inline-block;background:#B14A28;color:#fff;border-radius:999px;padding:4px 14px;font-weight:bold;margin-left:10px">直すもの　${fix}件</span>`;
  const fixRows = show.filter(r => r.sev === '要修正');
  const warnRows = show.filter(r => r.sev === '注意');
  const chairRows = show.filter(r => r.sev === '会長');
  const foot = done
    ? `<div class="card" style="background:#e8f3ec"><b>要修正は0件です。</b>私への依頼で「済」を押してください。安藤さんへ「上限管理を始められます」と届きます。</div>`
    : `<div class="card" style="background:#f3e0d4"><b>0件になったら「済」です。</b>安藤さんへ「上限管理を始められます」と届きます。</div>`;
  return `<h3>${y}年${m}月分の月末チェック</h3>${demoNote()}
    <p class="ptabs"><button type="button" onclick="leoCheckShift(-1)">← 前の月</button> <b>${y}年${m}月</b>${chip} <button type="button" onclick="leoCheckShift(1)">次の月 →</button></p>
    ${fixRows.length ? fixRows.map(leoCheckRowHtml).join('') : '<p>要修正はありません。</p>'}
    ${warnRows.length ? `<div id="chk_warn"><h4>注意（「済」の条件には入りません）</h4>` + warnRows.map(leoCheckRowHtml).join('') + '</div>' : ''}
    ${chairRows.length ? `<div id="chk_chair"><h4>齊藤さんへ（受給者証・契約の期限）</h4>` + chairRows.map(leoCheckRowHtml).join('') + '</div>' : ''}
    ${foot}`;
};

// ===== 請求（事務・管理者だけ）：児童マスタ（受給者証）→ CSVを作る。国保連への提出はここではしない =====
const KID_F = [['name', '児童名（日誌と同じ）'], ['kana', '児童フリガナ'], ['guardian_kana', '保護者フリガナ'], ['jukyusha_no', '受給者証番号（10桁）'], ['city_no', '市町村番号（6桁）'], ['kind', 'サービス種別'], ['cap_monthly', '負担上限月額'],
  ['mushouka', '無償化'], ['contract_days', '契約支給量（日）'], ['contract_start', '契約開始日'], ['contract_end', '受給者証の有効期限（終了日）'], ['first_date', '初回利用日（この契約で最初に来た日）'], ['birth_date', '生年月日（児発→放デイの切り替えに使う）'], ['kinyu_no', '事業者記入欄番号'], ['gensan', '計画未作成の減算']];
const OFFICE_GENSAN = [['支減', '支援プログラム未公表'], ['評価減', '自己評価結果等未公表'], ['開所減1', '開所時間減算（4時間未満）'], ['開所減2', '開所時間減算（4〜6時間）']];
LEO_VIEWS.seikyu = async function () {
  if (!canSeikyu()) return '<p>この画面は事務・管理者・児発管・請求担当だけです。</p>';
  const kids = DEMO ? DEMO_BILL.kids : await sb('leo_children?order=name'), { nikki } = await billData();
  const names = [...new Set(nikki.map(n => n.child))], known = new Set(kids.map(k => k.name)), missing = names.filter(n => !known.has(n));
  const gaps0 = kids.map(k => {
    const miss = [];
    if (!k.jukyusha_no) miss.push('受給者証番号');
    if (!k.city_no) miss.push('市町村番号');
    if (!k.kana) miss.push('氏名カナ');
    return miss.length ? esc(k.name) + '：' + miss.join('、') : '';
  }).filter(Boolean);
  return `<h3>請求CSVを作る（事務）</h3>${demoNote()}
    <p class="note">ここで作るのはファイルだけです。「請求CSVを作る」のあと、「会長へ送る」を押すと、会長の「私への依頼」に渡ります。国保連への送信は会長が行います。単価は6級地 10.36円（児発・放デイ／センター以外）。</p>
    ${gaps0.length ? '<p class="note" style="color:#c00">先に直す項目：' + gaps0.join('／') + '（<a href="#leo/userinfo">利用者情報</a>）</p>' : ''}
    <h4>1. 児童情報</h4><p class="note">受給者証・送迎・連絡先などの児童情報は、<a href="#leo/userinfo">利用者情報</a>で入力します（ここでは入力しません）。登録済み：${kids.length}人。${missing.length ? `<span style="color:#c00">この月の日誌にいて、未登録の児童：${missing.map(esc).join('、')}（<a href="#leo/userinfo">利用者情報</a>で追加）</span>` : ''}</p>
    <h4>2. ファイルを作る</h4>${monthTabs('seikyu')}<p class="note">上の月が、請求の対象月です。</p>
    <p class="note">事業所全体にかかる減算（今はなし。かかった月だけ印を付けます。基本報酬のサービスコードが減算用のコードに変わります）：
      ${OFFICE_GENSAN.map(([k, l]) => `<label><input type="checkbox" class="og" value="${k}">${l}</label>`).join(' ')}</p>
    <button onclick="makeCsv()">請求CSVを作る（K112/K122・K611）</button><div id="csv_out"></div>`;
};
// ===== 利用者情報（児童ごとにワンストップ）：受給者証(leo_children)・送迎の配慮(leo_child_care)・連絡先/送迎/アルバム(leo_child_info) =====
const UI = { sel: null, adding: false, tab: 'basic', roster: 'active' };
// アセスメント項目は assess_lib.js（Google フォームと同じ見出し。キーは leo_child_assess.data）。ここには置かない。
const DEMO_ASSESS = [{ name: '児童A', source: '見本', updated_at: '2026-10-01T00:00:00Z', data: { name_kana: '児童A（じどうえー）', school: '見本小学校 1年', allergy: '有り', allergy_detail: '卵（見本）', convulsion: 'いいえ', temp: '36.5' } }];

const WD = ['月', '火', '水', '木', '金', '土', '日'], TMODE = ['送迎あり', '迎えのみ', '送りのみ', '保護者送迎', 'なし'];
const INFO_F = [['guardian_name', '保護者氏名'], ['guardian_phone', '保護者 電話'], ['guardian_phone2', '予備の電話'], ['emergency_contact', '緊急連絡先（続柄・電話）'], ['home_address', '自宅住所']];
// leo_child_info / leo_child_care の文字数上限（DBの CHECK と同じ）。超えると保存が 400 になる
const INFO_LIM = { guardian_name: 100, guardian_phone: 60, guardian_phone2: 60, emergency_contact: 200, home_address: 200, pickup_place: 200, dropoff_place: 200, transport_note: 500, soudan_office: 100, soudan_person: 60 };
const INFO_LIM_L = { guardian_name: '保護者氏名', guardian_phone: '保護者 電話', guardian_phone2: '予備の電話', emergency_contact: '緊急連絡先', home_address: '自宅住所', pickup_place: '乗る場所', dropoff_place: '降りる場所', transport_note: '送迎のメモ', soudan_office: '相談支援事業所名', soudan_person: '担当の相談支援専門員' };
const CARE_NOTE_LIM = 1000;
function uiTooLong(o, lim, lab) {
  for (const f of Object.keys(lim)) {
    const v = o && o[f] != null ? String(o[f]) : '';
    const n = [...v].length;
    if (n > lim[f]) return `${lab[f] || f}は${lim[f]}文字以内で入れてください（今は${n}文字です）。`;
  }
  return '';
}
const UI_NAME_TABLES = [['leo_child_plan', 'name'], ['leo_child_assess', 'name'], ['leo_child_info', 'name'], ['leo_child_care', 'child'], ['leo_children', 'name']];
function uiCanon(s) {
  return typeof canonChildName === 'function' ? canonChildName(s) : String(s ?? '').replace(/\s+/g, ' ').trim();
}
function uiClustersOf(names) {
  if (typeof clusterChildNames === 'function') return clusterChildNames(names);
  return [...new Set((names || []).filter(n => n && !String(n).startsWith('※') && uiCanon(n)))].map(n => ({ label: uiCanon(n), raws: [n] }));
}
function uiNameRank(raw) {
  const c = uiCanon(raw);
  const n = typeof childTokens === 'function' ? childTokens(raw).length : (c ? c.split(' ').length : 0);
  return n * 10 + (String(raw) === c ? 1 : 0);
}
function uiFilled(v) {
  if (v == null || v === '') return false;
  if (Array.isArray(v)) return v.length > 0;
  return true;
}
function uiMergeObj(base, extra) {
  const out = { ...(base || {}) };
  for (const [k, v] of Object.entries(extra || {})) {
    if (k === 'data' && v && typeof v === 'object' && !Array.isArray(v)) {
      const d = { ...(out.data || {}) };
      for (const [dk, dv] of Object.entries(v)) if (uiFilled(dv)) d[dk] = dv;
      out.data = d;
    } else if (uiFilled(v)) out[k] = v;
  }
  return out;
}
function uiMergeByCluster(rows, key, clusters) {
  const map = {};
  for (const c of clusters) {
    const mine = (rows || []).filter(r => r && c.raws.includes(r[key]));
    mine.sort((a, b) => uiNameRank(a[key]) - uiNameRank(b[key]));
    let merged = null;
    for (const row of mine) merged = uiMergeObj(merged, row);
    if (merged) { merged[key] = c.label; map[c.label] = merged; }
  }
  return map;
}
function uiClusterLeftOn(idx, cluster) {
  let best = null;
  for (const r of [cluster.label, ...(cluster.raws || [])]) {
    const d = leftOnOf(idx, r);
    if (d && (!best || d < best)) best = d;
  }
  return best;
}
function uiClusterLeftDone(idx, cluster, todayStr) {
  return (cluster.raws || []).some(r => leftDone(idx, r, todayStr)) || leftDone(idx, cluster.label, todayStr);
}
function uiClusterMark(idx, cluster, todayStr) {
  const d = uiClusterLeftOn(idx, cluster);
  return d ? leftMark({ [cluster.label]: d }, cluster.label, todayStr) : '';
}
function uiAliasAttr(raws, label) {
  return esc(JSON.stringify((raws || []).filter(r => r !== label)));
}
function uiReadAliases(w) {
  try { const a = JSON.parse((w && w.dataset.aliases) || '[]'); return Array.isArray(a) ? a : []; }
  catch (e) { return []; }
}
async function uiDropSpaceAliases(w, name) {
  for (const raw of uiReadAliases(w)) {
    if (!raw || raw === name || uiCanon(raw) !== name) continue;
    for (const [t, c] of UI_NAME_TABLES)
      await sb(`${t}?${c}=eq.${encodeURIComponent(raw)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
  }
}
// 受給者証の原本確認の記録（いつ・誰が原本を見たか）。表は supabase/leo_jukyusha_check.sql。児発管・事務・管理者は追加・直す・消すができる
const DEMO_JCHECKS = [{ id: 2, child: 'テスト 太郎', checked_on: '2026-10-20', checked_by: '職員X', note: '更新後の受給者証を保護者が持参', created_at: '2026-10-20T06:10:00Z' }, { id: 1, child: 'テスト 太郎', checked_on: '2025-04-12', checked_by: '職員Y', note: null, created_at: '2025-04-12T05:00:00Z' }];
async function jcLoad(raws) {   // 児童の確認の履歴（新しい順）。表がまだない（SQL未実行）ときは null
  if (DEMO) return DEMO_JCHECKS.filter(r => raws.includes(r.child));
  const inList = raws.map(n => encodeURIComponent('"' + String(n).replace(/(["\\])/g, '\\$1') + '"')).join(',');
  try { return await sb(`leo_jukyusha_checks?child=in.(${inList})&select=id,child,checked_on,checked_by,note,created_at&order=checked_on.desc,id.desc`); } catch (e) { return null; }
}
const jcDay = d => String(d || '').slice(0, 10).replace(/-/g, '/');
function jcHtml(rows, mg, me) {
  if (rows === null) return mg ? `<div class="uic" id="jc_box"><h4>受給者証の原本の確認</h4><p class="note" style="padding:0 10px">原本を確認した記録の欄は、管理者が supabase/leo_jukyusha_check.sql を実行すると出ます。</p></div>` : '';
  const last = rows[0];
  return `<div class="uic" id="jc_box"><h4>受給者証の原本の確認（いつ・だれが原本を見たか）</h4>
    <style>.jc-t{width:calc(100% - 20px);margin:0 10px 8px;border-collapse:collapse}.jc-t th,.jc-t td{border-top:1px solid #e5e5ee;padding:5px 6px;text-align:left;font-size:14px;vertical-align:top}.jc-t th{font-size:12px;color:#5a5a70;font-weight:normal}.jc-add{border-top:1px dashed #ccd;margin:0 10px;padding:6px 0 10px}.jc-add .uig{padding:4px 0}.jc-edit{background:#f7f9ff;border:1px solid #cde;border-radius:8px;margin:6px 10px;padding:8px}</style>
    <p style="margin:6px 10px">${last ? `最後に原本を確認したのは <b>${esc(jcDay(last.checked_on))}</b>（${esc(last.checked_by)}）です。` : '<b style="color:#c60">原本を確認した記録は、まだありません。</b>'}</p><p style="margin:0 10px 6px"><small style="color:#667">受給者証の写真は保管しません。確認した日と職員だけを記録します。児発管・事務・管理者は直す・消すもできます。</small></p>
    ${rows.length ? `<table class="jc-t"><tr><th>確認した日</th><th>確認した職員</th><th>メモ</th><th>記録した日時</th>${mg ? '<th></th>' : ''}</tr>${rows.map(r => `<tr id="jc_row_${r.id}"><td><b>${esc(jcDay(r.checked_on))}</b></td><td>${esc(r.checked_by)}</td><td style="white-space:pre-wrap">${esc(r.note || '')}</td><td style="color:#667;font-size:12px">${esc(new Date(r.created_at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }))}</td>${mg ? `<td style="white-space:nowrap"><button type="button" class="back" onclick="jcEdit(${r.id})">直す</button> <button type="button" class="back" onclick="jcDel(${r.id})">消す</button></td>` : ''}</tr>`).join('')}</table>` : ''}
    <div id="jc_edit_box"></div>
    ${mg ? `<div class="jc-add"><div class="uig">
      <label><span>原本確認日</span><input type="date" id="jc_on" value="${today()}" max="${today()}"></label>
      <label><span>確認した職員</span><input id="jc_by" value="${esc(me || '')}" maxlength="60" placeholder="職員の名前"></label>
      <label class="wide"><span>メモ（任意。例：更新後の受給者証を保護者が持参）</span><input id="jc_note" maxlength="500"></label></div>
      <button type="button" onclick="jcAdd()">原本を確認した</button> <span id="jc_msg" class="note"></span></div>` : ''}</div>`;
}
window.jcAdd = async () => {
  const w = $('uiw'), name = w && uiCanon(w.dataset.name), m = $('jc_msg'), on = ($('jc_on').value || '').trim(), by = ($('jc_by').value || '').trim(), note = ($('jc_note').value || '').trim();
  if (!name) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) { m.textContent = '原本確認日を入れてください。'; return; }
  if (on > today()) { m.textContent = '原本確認日は、今日までの日付にしてください。'; return; }
  if (!by) { m.textContent = '確認した職員の名前を入れてください。'; return; }
  if (!confirm(`「${name}」の受給者証の原本を、${jcDay(on)} に ${by} が確認した、と記録します。\n${note ? 'メモ：' + note + '\n' : ''}\nよろしいですか？`)) return;
  if (DEMO) { m.textContent = '見本モードなので保存しません。'; return; }
  try {
    await sb('leo_jukyusha_checks', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify([{ child: name, checked_on: on, checked_by: by, note: note || null }]) });
    await renderLeoView('userinfo'); const mm = $('jc_msg'); if (mm) mm.textContent = '記録しました。';
  } catch (e) { m.textContent = '記録できませんでした：' + e.message; }
};
window.jcEdit = async (id) => {
  const box = $('jc_edit_box'); if (!box) return;
  let row = null;
  if (DEMO) row = DEMO_JCHECKS.find(r => r.id === id);
  else {
    try { row = (await sb(`leo_jukyusha_checks?id=eq.${id}&select=id,child,checked_on,checked_by,note`))[0]; } catch (e) { box.innerHTML = `<p class="note" style="color:#c00">${esc(e.message)}</p>`; return; }
  }
  if (!row) { box.innerHTML = '<p class="note">記録が見つかりません。</p>'; return; }
  box.innerHTML = `<div class="jc-edit"><h4 style="margin:0 0 6px">原本確認を直す</h4>
    <div class="uig">
      <label><span>原本確認日</span><input type="date" id="jc_e_on" value="${esc(String(row.checked_on).slice(0, 10))}" max="${today()}"></label>
      <label><span>確認した職員</span><input id="jc_e_by" value="${esc(row.checked_by || '')}" maxlength="60"></label>
      <label class="wide"><span>メモ</span><input id="jc_e_note" value="${esc(row.note || '')}" maxlength="500"></label>
    </div>
    <button type="button" onclick="jcSave(${id})">保存</button>
    <button type="button" class="back" onclick="$('jc_edit_box').innerHTML=''">やめる</button>
    <span id="jc_e_msg" class="note"></span></div>`;
  box.scrollIntoView({ block: 'nearest' });
};
window.jcSave = async (id) => {
  const m = $('jc_e_msg'), on = ($('jc_e_on').value || '').trim(), by = ($('jc_e_by').value || '').trim(), note = ($('jc_e_note').value || '').trim();
  if (!m) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) { m.textContent = '原本確認日を入れてください。'; return; }
  if (on > today()) { m.textContent = '原本確認日は、今日までの日付にしてください。'; return; }
  if (!by) { m.textContent = '確認した職員の名前を入れてください。'; return; }
  if (DEMO) { m.textContent = '見本モードなので保存しません。'; return; }
  try {
    await sb(`leo_jukyusha_checks?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ checked_on: on, checked_by: by, note: note || null }) });
    await renderLeoView('userinfo');
  } catch (e) { m.textContent = '保存できませんでした：' + e.message; }
};
window.jcDel = async (id) => {
  if (!confirm('この原本確認の記録を消します。よろしいですか？')) return;
  if (DEMO) { alert('見本モードなので消しません。'); return; }
  try {
    await sb(`leo_jukyusha_checks?id=eq.${id}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
    await renderLeoView('userinfo');
  } catch (e) { alert('消せませんでした：' + e.message); }
};
// 送迎のメモの画像。本体は非公開バケット。表にはパスだけ。公開URLは使わない。レオの利用者情報だけ。
const TN_IMG_BUCKET = 'leo-transport-notes';
const TN_IMG_MAX = 2 * 1024 * 1024;
const TN_IMG_MIME = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const TN_IMG_PATH = /^img\/[0-9a-f]{16,64}\.(png|jpg|jpeg|webp)$/;
let TN_IMG_BLOB = '';
const DEMO_TN_IMG = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="220"><rect width="320" height="220" rx="12" fill="#fff" stroke="#ccd"/><rect x="110" y="28" width="100" height="100" fill="#222"/><rect x="122" y="40" width="28" height="28" fill="#fff"/><rect x="170" y="40" width="28" height="28" fill="#fff"/><rect x="122" y="88" width="28" height="28" fill="#fff"/><text x="160" y="160" text-anchor="middle" font-size="18" fill="#333">見本のQR</text><text x="160" y="188" text-anchor="middle" font-size="14" fill="#666">児童A</text></svg>');
function tnTok() { return (JSON.parse(localStorage.getItem('sess') || '{}').token) || ''; }
function tnPathUrl(p) { return String(p || '').split('/').map(encodeURIComponent).join('/'); }
function tnImgReady(infos) { return DEMO || !(infos || []).length || (infos || []).some(r => r && Object.prototype.hasOwnProperty.call(r, 'transport_note_image')); }
function uiTnImgHtml(i, mg, nm, ready) {
  if (!nm) return '';
  if (!ready) return `<div class="wide ui-tn-box"><p class="note" style="padding:0">送迎のメモの画像欄は、管理者が supabase/leo_transport_note_image.sql を実行すると出ます。</p></div>`;
  const path = i && i.transport_note_image ? String(i.transport_note_image) : '';
  return `<div class="wide ui-tn-box" id="ui_tn_box" data-path="${esc(path)}">
    <span class="ui-tn-lab">送迎のメモの画像</span>
    <div id="ui_tn_view">${path ? '<p class="note" style="padding:0">画像を読み込んでいます…</p>' : '<p class="note" style="padding:0">画像はまだありません。</p>'}</div>
    ${mg ? `<div class="ui-tn-act"><p class="note" style="padding:4px 0 0">画像を置く（PNG・JPEG・WebP、2MBまで）</p>
      <input type="file" id="ui_tn_file" accept="image/png,image/jpeg,image/webp" hidden>
      <button type="button" class="back" onclick="$('ui_tn_file').click()">画像を選ぶ</button>
      ${path ? ' <button type="button" class="back" onclick="uiTnImgDel()">画像を外す</button>' : ''}
      <span id="ui_tn_msg" class="note"></span></div>` : ''}
    <p class="note ui-tn-priv">レオの職員だけが見られます。公開のリンクにはしません。</p></div>`;
}
async function tnImgBlobUrl(path) {
  if (DEMO) return DEMO_TN_IMG;
  if (!TN_IMG_PATH.test(path)) throw new Error('画像の置き場所が正しくありません。');
  const s = JSON.parse(localStorage.getItem('sess') || '{}');
  if (!DEMO && s.exp && s.exp < Date.now() + 30000) await refreshSess();
  const r = await fetch(C.supabaseUrl + '/storage/v1/object/authenticated/' + TN_IMG_BUCKET + '/' + tnPathUrl(path), {
    headers: { apikey: C.supabaseKey, Authorization: 'Bearer ' + tnTok() }
  });
  if (r.status === 401 && await refreshSess()) return tnImgBlobUrl(path);
  if (!r.ok) throw new Error('画像を読めませんでした（' + r.status + '）');
  return URL.createObjectURL(await r.blob());
}
async function uiTnImgShow() {
  const box = $('ui_tn_box'), view = $('ui_tn_view');
  if (!box || !view) return;
  const path = box.dataset.path || '';
  if (TN_IMG_BLOB) { try { URL.revokeObjectURL(TN_IMG_BLOB); } catch (e) {} TN_IMG_BLOB = ''; }
  const file = $('ui_tn_file');
  if (file) file.onchange = () => { if (file.files && file.files[0]) uiTnImgPut(file.files[0]); };
  if (!path) { view.innerHTML = '<p class="note" style="padding:0">画像はまだありません。</p>'; return; }
  try {
    const url = await tnImgBlobUrl(path);
    if (url.startsWith('blob:')) TN_IMG_BLOB = url;
    view.innerHTML = `<img class="ui-tn-img" alt="送迎のメモの画像" src="${url}">`;
  } catch (e) { view.innerHTML = `<p class="note" style="padding:0;color:#c00">${esc(e.message)}</p>`; }
}
function tnNewPath(ext) {
  const a = new Uint8Array(16); crypto.getRandomValues(a);
  return 'img/' + [...a].map(b => b.toString(16).padStart(2, '0')).join('') + '.' + ext;
}
async function tnImgUpload(path, file) {
  const r = await fetch(C.supabaseUrl + '/storage/v1/object/' + TN_IMG_BUCKET + '/' + tnPathUrl(path), {
    method: 'POST',
    headers: { apikey: C.supabaseKey, Authorization: 'Bearer ' + tnTok(), 'Content-Type': file.type, 'x-upsert': 'false' },
    body: file
  });
  if (r.status === 401 && await refreshSess()) return tnImgUpload(path, file);
  if (!r.ok) throw new Error('画像を保存できませんでした（' + r.status + '）。管理者が supabase/leo_transport_note_image.sql を実行したか確認してください。');
}
async function tnImgRemoveFile(path) {
  if (!path || !TN_IMG_PATH.test(path) || DEMO) return;
  await fetch(C.supabaseUrl + '/storage/v1/object/' + TN_IMG_BUCKET, {
    method: 'DELETE',
    headers: { apikey: C.supabaseKey, Authorization: 'Bearer ' + tnTok(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefixes: [path] })
  }).catch(() => {});
}
async function tnImgSavePath(name, path) {
  const rows = await sb(`leo_child_info?name=eq.${encodeURIComponent(name)}&select=name`);
  if (rows && rows.length) {
    await sb(`leo_child_info?name=eq.${encodeURIComponent(name)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ transport_note_image: path, updated_at: new Date().toISOString() }) });
  } else {
    await sb('leo_child_info?on_conflict=name', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([{ name, transport_note_image: path }]) });
  }
}
window.uiTnImgPut = async file => {
  const w = $('uiw'), name = w && uiCanon(w.dataset.name), m = $('ui_tn_msg'), box = $('ui_tn_box');
  if (!name || !file) return;
  const ext = TN_IMG_MIME[file.type];
  if (!ext) { if (m) m.textContent = 'PNG・JPEG・WebP の画像を選んでください。'; return; }
  if (file.size > TN_IMG_MAX) { if (m) m.textContent = '画像は2MBまでです。'; return; }
  if (DEMO) { if (m) m.textContent = '見本モードなので保存しません。'; return; }
  if (m) m.textContent = '保存しています…';
  const old = (box && box.dataset.path) || '';
  const path = tnNewPath(ext);
  try {
    await tnImgUpload(path, file);
    await tnImgSavePath(name, path);
    if (old && old !== path) await tnImgRemoveFile(old);
    await renderLeoView('userinfo');
    const mm = $('ui_tn_msg'); if (mm) mm.textContent = '画像を置きました。メモの文章はそのままです。';
  } catch (e) {
    await tnImgRemoveFile(path);
    if (m) m.textContent = e.message;
  }
};
window.uiTnImgDel = async () => {
  const w = $('uiw'), name = w && uiCanon(w.dataset.name), box = $('ui_tn_box'), m = $('ui_tn_msg');
  const path = (box && box.dataset.path) || '';
  if (!name || !path) return;
  if (!confirm('送迎のメモの画像を外します。メモの文章は残します。よろしいですか？')) return;
  if (DEMO) { if (m) m.textContent = '見本モードなので消しません。'; return; }
  try {
    await tnImgSavePath(name, null);
    await tnImgRemoveFile(path);
    await renderLeoView('userinfo');
    const mm = $('ui_tn_msg'); if (mm) mm.textContent = '画像を外しました。メモの文章はそのままです。';
  } catch (e) { if (m) m.textContent = e.message; }
};
LEO_VIEWS.userinfo = async function () {
  leoUserinfoFromHash();
  const mg = canManage();
  const safeSheet = async kind => { try { return await sheetRows(kind); } catch (e) { return []; } };
  const [kids, kinds, infos, cares, nk, asses, plans, kataRows, keiRows] = DEMO ? [DEMO_BILL.kids, DEMO_BILL.kids, DEMO_LEFT_INFOS, [], DEMO_BILL.nikki, DEMO_ASSESS, [], DEMO_DATA.kata, DEMO_DATA.keikaku] : await Promise.all([mg ? sb('leo_children?order=name') : [], leoChildKinds(), sb('leo_child_info?order=name').catch(() => []), sb('leo_child_care').catch(() => []), billData().then(d => d.nikki).catch(() => []), sb('leo_child_assess?order=name').catch(() => []), sb('leo_child_plan').catch(() => []), safeSheet('kata'), safeSheet('keikaku')]);
  const LEFT = leftIndex(infos), tday = today();
  const rawNames = [...new Set([...kids.map(x => x.name), ...infos.map(x => x.name), ...cares.map(x => x.child), ...asses.map(x => x.name), ...plans.map(x => x.name), ...nk.map(n => n.child), ...kataRows.map(r => r['児童名']), ...keiRows.map(r => r['児童名'])])].filter(n => n && !String(n).startsWith('※'));
  const clusters = uiClustersOf(rawNames);
  if (UI.sel) { const hit = clusters.find(c => c.label === UI.sel || c.raws.includes(UI.sel)); if (hit) UI.sel = hit.label; }
  const PLN = uiMergeByCluster(plans, 'name', clusters);
  const A = uiMergeByCluster(asses, 'name', clusters);
  const I = uiMergeByCluster(infos, 'name', clusters), K = uiMergeByCluster(kids, 'name', clusters);
  // 一覧の並び：leo_child_info.sort_order（小さい順）。無い児童は後ろに、あいうえお順のまま（supabase/leo_child_order.sql）
  const clustersOrdered = typeof sortChildClusters === 'function' ? sortChildClusters(clusters, c => (I[c.label] || {}).sort_order) : clusters;
  const C = Object.fromEntries(Object.entries(uiMergeByCluster(cares.map(x => ({ ...x, name: x.child })), 'name', clusters)).map(([k, v]) => [k, v.note]));
  const css = `<style>.ui-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:8px 0}.ui-list a{display:block;border:1px solid #ccd;border-radius:8px;padding:10px;background:#fff;text-decoration:none;color:#222}.ui-list a small{display:block;color:#666}.uic{border:1px solid #ccd;border-radius:8px;margin:8px 0;background:#fff}.uic h4{margin:0;padding:8px 10px;background:#eef;border-radius:8px 8px 0 0}.uig{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:6px 12px;padding:8px 10px}.uig label span{display:block;font-size:.8em;color:#555}.uig input:not([type=checkbox]),.uig select,.uig textarea{width:100%;box-sizing:border-box;margin:2px 0;padding:8px}.uig .wide{grid-column:1/-1}.uil a{margin-right:10px}.ui-tn-box{min-width:0;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere}.ui-tn-lab{display:block;font-size:.8em;color:#555}.ui-tn-img{display:block;max-width:100%;width:auto;height:auto;margin:6px 0;border:1px solid #ccd;border-radius:8px;background:#fff}.ui-tn-act{margin-top:6px}.ui-tn-act .back{width:auto;display:inline-block;margin:4px 6px 4px 0}.ui-tn-priv{padding:4px 0 0;margin:0}</style>`;
  const nm = UI.sel;
  const cur = clusters.find(c => c.label === nm) || (nm ? { label: nm, raws: [nm] } : null);
  const mark = cur ? uiClusterMark(LEFT, cur, tday) : '';
  const aliasAttr = ` data-aliases="${uiAliasAttr(cur ? cur.raws : [], nm || '')}"`;
  const clusterLeft = cur ? (uiClusterLeftOn(LEFT, cur) || '') : '';
  if (!nm && !UI.adding) {
    const shown = clustersOrdered.filter(c => UI.roster === 'left' ? uiClusterLeftDone(LEFT, c, tday) : !uiClusterLeftDone(LEFT, c, tday));
    const nLeft = clusters.filter(c => uiClusterLeftDone(LEFT, c, tday)).length;
    return `<h3>利用者情報</h3>${demoNote()}${css}<p class="note">児童ごとの受給者証・送迎・連絡先・Googleフォト・個別支援計画を、ここ1か所にまとめています。児童を選んでください。空白の違い（全角・半角・連続）と、一人に定まる「名前だけ／姓つき」は同じ児童として表示します。${mg ? '' : '（見るだけです。直すのは児発管・事務・管理者）'}</p>
      <p class="ptabs"><button class="${UI.roster === 'active' ? 'on' : ''}" onclick="uiRoster('active')">在籍（${clusters.length - nLeft}）</button><button class="${UI.roster === 'left' ? 'on' : ''}" onclick="uiRoster('left')">退所児童（${nLeft}）</button></p>
      <div class="ui-list">${shown.map(c => `<a href="#" onclick="uiOpen(${esc(JSON.stringify(c.label))});return false" style="${uiClusterLeftDone(LEFT, c, tday) ? 'background:#f3f3f3;border-style:dashed' : ''}"><b>${esc(c.label)}</b>${uiClusterMark(LEFT, c, tday)}<small>${[leoCardService(c.label, kinds, ''), K[c.label] ? '受給者証' + (K[c.label].jukyusha_no ? '○' : '未') : '', I[c.label] ? (I[c.label].transport_mode || '') : '送迎未入力'].filter(Boolean).join(' ／ ')}${c.raws.length > 1 ? ' ／ 表記 ' + c.raws.map(esc).join('、') : ''}</small></a>`).join('') || `<p>${UI.roster === 'left' ? '退所した児童はいません。' : '在籍の児童はいません。'}</p>`}</div>
      ${mg ? `<button onclick="uiAdd()">＋ 児童を追加</button>` : ''}
      <p class="note">退所にしても記録は消えません。退所日の翌日以降、利用予定・カレンダー・送迎に出なくなります。型表の保存は不要です。請求CSVは <a href="#leo/seikyu">請求</a> から（ここの受給者証の内容が使われます）。</p>`;
  }
  const k = K[nm] || {}, i = I[nm] || {}, ro = mg ? '' : 'disabled';
  const kindNow = leoKindOf(nm, kinds);
  const onJk = !!nm && !UI.adding && UI.tab === 'jukyusha';
  const JC = onJk ? await jcLoad(cur.raws) : undefined, jcMe = onJk && mg && !DEMO ? await myName().catch(() => '') : onJk && DEMO ? DEMO_DATA.me : '';   // 原本確認の履歴と、記入欄の初期値（ログイン中の職員名）
  const SC = DEMO || infos.some(r => r && 'soudan_office' in r);   // 相談支援の列がある（supabase/leo_jukyusha_form.sql を実行ずみ）ときだけ欄を出す・保存する
  const TN_IMG_READY = tnImgReady(infos);   // 送迎のメモの画像列がある（supabase/leo_transport_note_image.sql を実行ずみ）ときだけ画像欄を出す
  const tabBar = on => `<p>${[['basic', '基本'], ['jukyusha', '受給者証'], ['assess', 'アセスメント' + (A[nm] ? '' : '（未入力）')], ['plan', '個別支援計画' + (PLN[nm] ? '' : '（未入力）')]].map(([t, l]) => t === on ? `<b style="padding:6px 10px;border-bottom:3px solid #36c">${l}</b>` : `<button class="back" onclick="uiTab('${t}')">${l}</button>`).join(' ')}</p>`;
  if (UI.tab === 'plan' && nm) {
    const p = PLN[nm] || {};
    const tabs = tabBar('plan');
    return `<button class="back" onclick="uiOpen(null)">← 児童の一覧へ</button>${css}<h3>${esc(nm)}${mark}${demoNote()}</h3>${tabs}
      <p class="note">現行の個別支援計画の本文です。今日の利用児童のカードから読めます。${p.updated_at ? '更新：' + esc(String(p.updated_at).slice(0, 10)) + '。' : 'まだ入っていません。'}${mg ? '' : '（見るだけです。直すのは児発管・事務・管理者）'}</p>
      <div id="uiw" data-name="${esc(nm)}"${aliasAttr}><div class="uic"><div class="uig">
        <label><span>期（例：第2期）</span><input data-t="pl" data-f="term" value="${esc(p.term || '')}" ${ro}></label>
        <label><span>計画期間</span><input data-t="pl" data-f="period" value="${esc(p.period || '')}" ${ro}></label>
        <label class="wide"><span>元の計画書（Googleドキュメント等）のリンク　https://…</span><input data-t="pl" data-f="source_url" type="url" value="${esc(p.source_url || '')}" ${ro}></label>
        <label class="wide"><span>計画書の本文（援助の方針・長期目標・短期目標と支援内容）。元の計画書からコピーして貼れます</span><textarea data-t="pl" data-f="body" rows="22" ${ro}>${esc(p.body || '')}</textarea></label></div></div>
        ${p.source_url ? `<p class="uil"><a href="${esc(p.source_url)}" target="_blank" rel="noopener">📄 元の計画書を開く</a></p>` : ''}</div>
      ${mg ? `<button onclick="uiSavePlan()">保存</button> <span id="ui_msg"></span>` : ''}`;
  }
  if (UI.tab === 'assess' && nm) {
    const a = A[nm] || {}, d = a.data || {};
    const tabs = tabBar('assess');
    if (typeof AssessForm === 'undefined') return `<button class="back" onclick="uiOpen(null)">← 児童の一覧へ</button>${css}<h3>${esc(nm)}</h3>${tabs}<p class="note">アセスメントの項目を読み込めませんでした。</p>`;
    const known = new Set(AssessForm.KEYS), extra = {};
    Object.entries(d).forEach(([k, v]) => { if (!known.has(k) && v != null && String(v) !== '') extra[k] = v; });
    const fields = AssessForm.SPEC.map(([title, rows]) => `<div class="uic"><h4>${esc(title)}</h4>${title === AssessForm.PHOTO_SEC ? `<p class="note" style="padding:0 10px">${esc(AssessForm.PHOTO_NOTE)}</p>` : ''}<div class="uig">${rows.map(([k, short, label, type]) => {
      const f = { k, short, label, type }, alert = (type === 'ari' && d[k] === '有り') || (type === 'yn' && d[k] === 'はい');
      return `<label class="${type === 'area' || type === 'url' ? 'wide' : ''}"${alert ? ' style="background:#fce4d6;border-radius:6px"' : ''}><span>${AssessForm.labelHtml(f)}</span>${AssessForm.control(f, d[k] || '', !mg)}</label>`;
    }).join('')}</div></div>`).join('');
    return `<button class="back" onclick="uiOpen(null)">← 児童の一覧へ</button>${css}<h3>${esc(nm)}${mark}${demoNote()}</h3>${tabs}
      <p class="note">${a.source ? '取り込み元：' + esc(a.source) + '。' : 'まだ入力がありません。'}診断名・服薬などの機微情報を含みます。レオ職員だけが見られます。${mg ? '' : '（見るだけです。直すのは児発管・事務・管理者）'} 保護者に入力してもらうときは <a href="#leo/assess">アセスメント</a> からリンクを作れます（新規の児童も、先に登録しなくて大丈夫です）。</p>
      <div id="uiw" data-name="${esc(nm)}" data-as-extra="${esc(JSON.stringify(extra))}"${aliasAttr}>${fields}</div>
      ${mg ? `<button onclick="uiSaveAssess()">保存</button> <span id="ui_msg"></span>` : ''}`;
  }
  const kin = (f, l, v, extra = '') => `<label><span>${l}</span><input data-t="info" data-f="${f}" value="${esc(v ?? '')}" ${extra} ${ro}></label>`;
  const jk = mg ? `<div class="uic"><h4>受給者証（請求に使います）</h4><div class="uig">${KID_F.filter(([f]) => f !== 'name').map(([f, l]) => `<label><span>${l}</span>${kidInput(k, f, k[f])}</label>`).join('')}</div></div>` : '';
  const scCard = `<div class="uic"><h4>相談支援</h4><div class="uig">${SC ? kin('soudan_office', '相談支援事業所名', i.soudan_office, 'maxlength="100"') + kin('soudan_person', '担当の相談支援専門員', i.soudan_person, 'maxlength="60"') : '<p class="note wide">相談支援事業所・担当者の欄は、管理者が supabase/leo_jukyusha_form.sql を実行すると出ます。</p>'}</div></div>`;
  if (onJk) {   // 「受給者証」タブ：受給者証・原本の確認・相談支援（保存は uiSaveJk。送迎などの欄はこのタブにないので触りません）
    return `<button class="back" onclick="uiOpen(null)">← 児童の一覧へ</button>${css}<h3>${esc(nm)}${mark}${demoNote()}</h3>${tabBar('jukyusha')}
      <p class="note">受給者証の内容（請求に使います）、原本をいつ・だれが確認したか、相談支援事業所です。保護者の入力は <a href="#leo/jukyusha">受給者証の入力（保護者）</a> で確認して反映できます。${mg ? '' : '（見るだけです。直すのは児発管・事務・管理者）'}</p>
      <div id="uiw" data-name="${esc(nm)}"${aliasAttr}>${jk}${JC !== undefined ? jcHtml(JC, mg, jcMe) : ''}${scCard}</div>
      ${mg ? `<button onclick="uiSaveJk()">保存</button> <span id="ui_msg"></span><span class="note"> 上の「受給者証」と「相談支援」を保存します。「原本を確認した」は、その場で別に記録します。</span>` : ''}`;
  }
  const leaveBox = nm ? `<div class="uic"><h4>退所</h4><p class="note">退所日を入れると、その日までは今まで通り、翌日以降は利用予定・カレンダー・送迎に出なくなります。記録は消えません。型表は変更しません（型表の「保存」は押さないでください）。日付を空にして「保存」しても、すでに入っている退所日は消えません。取り消すときは「復帰する」を押します。</p>
      ${mg ? `<div class="uig"><label><span>退所日（この日まで在籍）</span><input type="date" id="ui_left" data-was="${clusterLeft ? '1' : ''}" value="${esc(String(clusterLeft).slice(0, 10))}"></label></div>
        <p style="padding:0 10px 10px"><button type="button" onclick="uiLeave()">退所にする</button>${clusterLeft ? ` <button type="button" onclick="uiReturn()">復帰する</button>` : ''}</p>` : `<p style="padding:0 10px 10px">${clusterLeft ? `退所日：${esc(String(clusterLeft).slice(0, 10).replace(/-/g, '/'))}` : '在籍中'}</p>`}</div>` : '';
  return `<button class="back" onclick="uiOpen(null)">← 児童の一覧へ</button>${css}<h3>${nm ? esc(nm) : '（新しい児童）'}${nm ? mark : ''}${demoNote()}</h3>
    ${cur && cur.raws.length > 1 ? `<p class="note">同じ児童としてまとめています（${cur.raws.map(esc).join('、')}）。保存すると、空白だけ違う表記は「${esc(nm)}」に揃えます。</p>` : ''}
    <div id="uiw" data-name="${esc(nm || '')}"${aliasAttr}>
    ${UI.adding ? `<div class="uic"><div class="uig"><label><span>児童名（日誌と同じ表記）</span><input id="ui_newname" data-t="new"></label></div></div>` : ''}
    ${nm ? tabBar('basic') : ''}
    <p class="uil">${i.album_url ? `<a href="${esc(i.album_url)}" target="_blank" rel="noopener">📷 Googleフォト アルバム</a>` : ''}</p>
    ${UI.adding ? jk + scCard : ''}
    ${nm && !UI.adding ? `<div class="uic"><h4>サービス種別</h4><div class="uig"><label><span>サービス種別（児発／放デイ）</span>${leoKindSelect(kindNow, 'data-t="kid" data-f="kind"', !mg)}</label></div><p class="note" style="padding:0 10px 8px">予定の画面に出るサービス名です。児発は児童発達支援、放デイは放課後等デイサービス。受給者証タブのサービス種別と同じです。</p></div>` : ''}
    <div class="uic"><h4>① 送迎</h4><div class="uig">
      <label><span>送迎の種類</span><select data-t="info" data-f="transport_mode" ${ro}><option value=""></option>${TMODE.map(o => `<option ${o === i.transport_mode ? 'selected' : ''}>${o}</option>`).join('')}</select></label>
      <label class="wide"><span>送迎の曜日</span>${WD.map(w => `<label style="display:inline-block;margin-right:10px"><input type="checkbox" class="ui_wd" value="${w}" ${(i.transport_days || []).includes(w) ? 'checked' : ''} ${ro}> ${w}</label>`).join('')}</label>
      ${kin('pickup_place', '乗る場所（迎え）', i.pickup_place)}${kin('dropoff_place', '降りる場所（送り）', i.dropoff_place)}
      <label class="wide"><span>送迎の配慮（座席・チャイルドシート・引き渡し相手・アレルギー等）※送迎画面にも出ます（1000文字まで）</span><textarea data-t="care" data-f="note" rows="3" ${ro}>${esc(C[nm] || '')}</textarea></label>
      <label class="wide"><span>送迎のメモ（500文字まで）</span><textarea data-t="info" data-f="transport_note" rows="8" ${ro}>${esc(i.transport_note || '')}</textarea></label>
      ${uiTnImgHtml(i, mg, nm, TN_IMG_READY)}</div></div>
    <div class="uic"><h4>② 保護者・連絡先</h4><div class="uig">${INFO_F.map(([f, l]) => kin(f, l, i[f])).join('')}</div></div>
    <div class="uic"><h4>③ Googleフォト・メモ</h4><div class="uig">${kin('album_url', '共有アルバムのリンク（https://…）', i.album_url, 'type="url"')}<label class="wide"><span>メモ</span><textarea data-t="info" data-f="note" rows="3" ${ro}>${esc(i.note || '')}</textarea></label></div></div>
    ${leaveBox}
    </div>${mg ? `<button onclick="uiSave()">保存</button> <span id="ui_msg"></span>` : ''}${mg && nm ? `<p style="margin-top:28px"><button onclick="uiDelete()" style="color:#c00;border-color:#c00">この児童を削除</button></p>` : ''}`;
};
window.uiRoster = mode => { UI.roster = mode; renderLeoView('userinfo'); };
async function uiWriteLeft(name, day) {
  const w = $('uiw');
  const names = [...new Set([uiCanon(name), name, ...uiReadAliases(w)].filter(Boolean))];
  const rows = names.map(n => ({ name: n, left_on: day, updated_at: new Date().toISOString() }));
  await sb('leo_child_info?on_conflict=name', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows) });
}
window.uiLeave = async () => {
  const w = $('uiw'), name = w && w.dataset.name, m = $('ui_msg'), day = ($('ui_left') && $('ui_left').value || '').trim();
  if (!name) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) { if (m) m.textContent = '退所日を入れてください。'; return; }
  if (!confirm(`「${name}」を ${day.replace(/-/g, '/')} で退所にします。\n\n記録は消えません。この日の翌日以降、利用予定・カレンダー・送迎に出なくなります。\n型表は変更しません。`)) return;
  if (DEMO) { if (m) m.textContent = '見本モードなので保存しません。'; return; }
  try { await uiWriteLeft(name, day); await renderLeoView('userinfo'); const mm = $('ui_msg'); if (mm) mm.textContent = '退所にしました。記録はそのままです。'; }
  catch (e) { if (m) m.textContent = e.message + '（退所日を保存できないときは、管理者が supabase/leo_left.sql を実行したか確認してください）'; }
};
window.uiReturn = async () => {
  const w = $('uiw'), name = w && w.dataset.name, m = $('ui_msg');
  if (!name) return;
  if (!confirm(`「${name}」の退所を取り消して、在籍に戻します。記録はそのままです。`)) return;
  if (DEMO) { if (m) m.textContent = '見本モードなので保存しません。'; return; }
  try { await uiWriteLeft(name, null); await renderLeoView('userinfo'); const mm = $('ui_msg'); if (mm) mm.textContent = '在籍に戻しました。'; }
  catch (e) { if (m) m.textContent = e.message + '（管理者が supabase/leo_left.sql を実行したか確認してください）'; }
};
window.uiDelete = async () => {
  const w = $('uiw'), name = w && w.dataset.name, m = $('ui_msg'); if (!name) return;
  const aliases = uiReadAliases(w).filter(n => n && n !== name);
  const extra = aliases.length ? `\n同じ児童の別表記も消します：${aliases.join('、')}` : '';
  if (!confirm(`「${name}」を削除します。${extra}\n\n消えるもの：受給者証・送迎・連絡先・アセスメント（利用者情報の全項目）\n消えないもの：日誌などの記録\n\n元に戻せません。よろしいですか？`)) return;
  if (DEMO) { alert('見本モードなので削除しません。'); return; }
  try {
    const names = [...new Set([name, ...uiReadAliases(w)])];
    try {
      const infos = await sb(`leo_child_info?name=in.(${names.map(n => encodeURIComponent('"' + String(n).replace(/(["\\])/g, '\\$1') + '"')).join(',')})&select=transport_note_image`).catch(() => []);
      for (const r of infos || []) if (r && r.transport_note_image) await tnImgRemoveFile(r.transport_note_image);
    } catch (e) {}
    for (const n of names) for (const [t, c] of UI_NAME_TABLES)
      await sb(`${t}?${c}=eq.${encodeURIComponent(n)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
    UI.sel = null; UI.adding = false; await renderLeoView('userinfo'); const mm = $('ui_msg'); if (mm) mm.textContent = '削除しました。';
  } catch (e) { (m || { }).textContent = e.message; alert('削除できませんでした：' + e.message); }
};
window.uiTab = t => { UI.tab = t; renderLeoView('userinfo'); window.scrollTo(0, 0); };
window.uiOpen = n => { UI.tab = 'basic'; UI.sel = n; UI.adding = false; renderLeoView('userinfo'); window.scrollTo(0, 0); };
window.uiAdd = () => { UI.sel = null; UI.adding = true; renderLeoView('userinfo'); };
const kidInput = (k, f, v) => { const h = document.createElement('div'); return (f === 'kind' ? leoKindSelect(v, 'data-t="kid" data-f="kind"', false)
    : f === 'cap_monthly' ? `<select data-t="kid" data-f="cap_monthly">${[0, 4600, 37200].map(o => `<option ${o == v ? 'selected' : ''}>${o}</option>`).join('')}</select>`
    : f === 'mushouka' ? `<input type="checkbox" data-t="kid" data-f="mushouka" ${v ? 'checked' : ''}>`
    : f === 'gensan' ? `<select data-t="kid" data-f="gensan">${[['', 'なし'], ['未計画', '未作成（1〜2月目）'], ['未計画2', '未作成（3月目以降）']].map(([o, l]) => `<option value="${o}" ${(v || [])[0] === o || (!o && !(v || []).length) ? 'selected' : ''}>${l}</option>`).join('')}</select>`
    : `<input data-t="kid" data-f="${f}" value="${esc(v ?? '')}" ${/contract_start|contract_end|first_date|birth_date/.test(f) ? 'type="date"' : ''}>`); };
async function uiSavePlan() {
  const w = $('uiw'), m = $('ui_msg'), name = uiCanon(w.dataset.name), o = {};
  w.querySelectorAll('[data-t="pl"]').forEach(x => o[x.dataset.f] = x.value.trim() || null);
  if (o.source_url && !/^https:\/\//.test(o.source_url)) { m.textContent = 'リンクは https:// で始まるものを入れてください。'; return; }
  if (DEMO) { m.textContent = '見本モードなので保存しません。'; return; }
  try {
    await sb('leo_child_plan?on_conflict=name', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([{ name, ...o, updated_at: new Date().toISOString() }]) });
    await uiDropSpaceAliases(w, name);
    UI.sel = name; await renderLeoView('userinfo'); $('ui_msg').textContent = '保存しました。';
  } catch (e) { m.textContent = e.message; }
}
async function uiSaveAssess() {
  const w = $('uiw'), m = $('ui_msg'), name = uiCanon(w.dataset.name), data = {};
  w.querySelectorAll('[data-t="as"]').forEach(x => { if (x.value.trim()) data[x.dataset.f] = x.value.trim(); });
  let extra = {};
  try { extra = JSON.parse(w.dataset.asExtra || '{}'); } catch (e) { extra = {}; }
  Object.entries(extra).forEach(([k, v]) => { if (data[k] == null && v != null && String(v).trim() !== '') data[k] = v; });
  const bad = typeof AssessForm !== 'undefined' ? AssessForm.staffCheck(data) : '';
  if (bad) { m.textContent = bad; return; }
  if (DEMO) { m.textContent = '見本モードなので保存しません。'; return; }
  try {
    await sb('leo_child_assess?on_conflict=name', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([{ name, data, source: 'ポータル入力', updated_at: new Date().toISOString() }]) });
    await uiDropSpaceAliases(w, name);
    UI.sel = name; await renderLeoView('userinfo'); $('ui_msg').textContent = '保存しました。';
  } catch (e) { m.textContent = e.message; }
}
async function uiSaveJk() {   // 「受給者証」タブの保存：受給者証（leo_children）と相談支援（leo_child_info の2列だけ）。送迎・連絡先・メモは触らない
  const w = $('uiw'), m = $('ui_msg'), name = uiCanon(w.dataset.name);
  const get = t => { const o = {}; w.querySelectorAll(`[data-t="${t}"][data-f]`).forEach(x => o[x.dataset.f] = x.type === 'checkbox' ? x.checked : x.value.trim()); return o; };
  const kid = get('kid'), info = get('info');
  const childWrite = leoChildWrite(kid, name);
  if (childWrite.error) { m.textContent = childWrite.error; return; }
  const hasInfo = 'soudan_office' in info || 'soudan_person' in info;
  if (hasInfo) { info.name = name; Object.keys(info).forEach(f => { if (info[f] === '') info[f] = null; }); }
  const tooJk = uiTooLong(info, INFO_LIM, INFO_LIM_L);
  if (tooJk) { m.textContent = tooJk; return; }
  if (DEMO) { m.textContent = '見本モードなので保存しません。'; return; }
  const up = (t, k, r) => sb(`${t}?on_conflict=${k}`, { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([r]) });
  try {
    if (!childWrite.skip) await up('leo_children', 'name', childWrite.row);
    if (hasInfo) await up('leo_child_info', 'name', info);
    await uiDropSpaceAliases(w, name);
    UI.sel = name; await renderLeoView('userinfo'); $('ui_msg').textContent = '保存しました。';
  } catch (e) { m.textContent = e.message; }
}
async function uiSave() {
  const w = $('uiw'), m = $('ui_msg'), name = uiCanon(UI.adding ? $('ui_newname').value : w.dataset.name);
  if (!name) { m.textContent = '児童名を入れてください。'; return; }
  const get = t => { const o = {}; w.querySelectorAll(`[data-t="${t}"][data-f]`).forEach(x => o[x.dataset.f] = x.type === 'checkbox' ? x.checked : x.value.trim()); return o; };
  const kid = get('kid'), info = get('info'), care = get('care');
  const childWrite = leoChildWrite(kid, name);
  if (childWrite.error) { m.textContent = childWrite.error; return; }
  const leftEl = $('ui_left');
  if (leftEl && leftEl.value.trim()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(leftEl.value.trim())) { m.textContent = '退所日は日付で入れてください。'; return; }
    info.left_on = leftEl.value.trim();
  }
  info.name = name; info.transport_days = [...w.querySelectorAll('.ui_wd:checked')].map(x => x.value);
  Object.keys(info).forEach(f => { if (info[f] === '') info[f] = null; }); info.transport_days = info.transport_days || [];
  if (info.album_url && !/^https:\/\//.test(info.album_url)) { m.textContent = 'アルバムのリンクは https:// で始まるものを入れてください。'; return; }
  const too = uiTooLong(info, INFO_LIM, INFO_LIM_L) || (care.note && [...care.note].length > CARE_NOTE_LIM ? `送迎の配慮は${CARE_NOTE_LIM}文字以内で入れてください（今は${[...care.note].length}文字です）。` : '');
  if (too) { m.textContent = too; return; }
  if (DEMO) { m.textContent = '見本モードなので保存しません。'; return; }
  const up = (t, k, r) => sb(`${t}?on_conflict=${k}`, { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([r]) });
  try {
    if (!childWrite.skip) await up('leo_children', 'name', childWrite.row);
    await up('leo_child_info', 'name', info);
    await up('leo_child_care', 'child', { child: name, note: care.note || null });
    await uiDropSpaceAliases(w, name);
    UI.sel = name; UI.adding = false; await renderLeoView('userinfo'); $('ui_msg').textContent = '保存しました。';
  } catch (e) { m.textContent = e.message + (info.left_on ? '（退所日を保存できないときは、管理者が supabase/leo_left.sql を実行したか確認してください）' : ''); }
}
const loadSjis = () => window.Encoding ? Promise.resolve() : new Promise((ok, ng) => { const s = document.createElement('script');
  s.src = 'vendor/encoding.min.js'; s.onload = ok; s.onerror = () => ng(new Error('文字コード変換の部品を読み込めませんでした')); document.head.appendChild(s); });
async function makeCsv() {
  const out = $('csv_out'), office = '2450201047';
  const _o = office;
  try { await loadSjis(); if (!window.LeoBilling) await new Promise((ok, ng) => { const s = document.createElement('script'); s.src = 'leo_billing.js'; s.onload = ok; s.onerror = ng; document.head.appendChild(s); });
    const kids = DEMO ? DEMO_BILL.kids : await sb('leo_children'), { nikki, flags } = await billData(), F = {}, K = {};
    flags.forEach(f => F[f.day + f.child] = f);
    kids.forEach(k => K[k.name] = { ...k, contract_start: (k.contract_start || '').replace(/-/g, ''), first_date: (k.first_date || '').replace(/-/g, '') });
    const og = [...document.querySelectorAll('input.og:checked')].map(i => i.value);
    const recs = nikki.map(n => { const f = F[n.day + n.child] || {}; return { day: n.day, child: n.child, status: n.kind === '欠席' ? '欠席' : '出席', start: n.start_time, end: n.end_time,
      pick: isTrip(n.pick_driver), drop: isTrip(n.drop_driver), holiday: f.holiday, absent_support: f.absent_support, kosodate: f.kosodate }; });
    const ym = BILL_MONTH.replace('-', ''), r = LeoBilling.build(ym, office, K, recs, og), chk = await billChecks(nikki, flags);
    const nm = [...new Set(nikki.map(n => n.child))].filter(n => !K[n]);
    const exp = Object.values(K).filter(k => k.contract_end && nikki.some(n => n.child === k.name) && String(k.contract_end).replace(/-/g, '').slice(0, 6) < ym).map(k => `${k.name}：受給者証の有効期限（${k.contract_end}）が対象月より前です。新しい受給者証の内容に更新してください`);
    const blobOf = (rows) => new Blob([new Uint8Array(Encoding.convert(Encoding.stringToCode(LeoBilling.toCsv(rows)), { to: 'SJIS', from: 'UNICODE' }))], { type: 'text/csv' });
    const file = (rows, name) => { const b = blobOf(rows); return `<a class="card" style="display:inline-block" href="${URL.createObjectURL(b)}" download="${name}">⬇ ${name}</a>`; };
    const yen = n => n.toLocaleString('ja-JP');
    const used = [...new Set(nikki.map(n => n.child))];
    const gaps = used.map(n => {
      const k = K[n]; if (!k) return n + '：マスタがないので入れていません';
      const miss = [];
      if (!k.jukyusha_no) miss.push('受給者証番号');
      if (!k.city_no) miss.push('市町村番号');
      if (!k.kana) miss.push('氏名カナ');
      return miss.length ? n + '：' + miss.join('、') + 'がない（利用者情報で入れてください）' : '';
    }).filter(Boolean);
    const n112 = 'K112' + ym.slice(2) + '.CSV', n611 = 'K611' + ym.slice(2) + '.CSV';
    if (typeof SEIKYU_READY !== 'undefined') SEIKYU_READY['leo:' + BILL_MONTH] = [{ name: n112, blob: blobOf(r.claim) }, { name: n611, blob: blobOf(r.jisseki) }];
    const send = (typeof seikyuSendBtnHtml === 'function' && !(typeof DEMO !== 'undefined' && DEMO)) ? seikyuSendBtnHtml('leo', BILL_MONTH) : '';
    out.innerHTML = `${file(r.claim, n112)} ${file(r.jisseki, n611)}
      ${send}
      <table class="tbl"><tr><th>児童</th><th>利用日数</th><th>送迎(片道)</th><th>単位</th><th>費用</th><th>利用者負担</th><th>給付費</th></tr>${r.bills.map(b => `<tr><td>${esc(b.name)}</td><td>${b.use}</td><td>${b.trips}</td><td>${yen(b.units)}</td><td>${yen(b.cost)}</td><td>${yen(b.burden)}</td><td>${yen(b.benefit)}</td></tr>`).join('')}</table>
      <h4>足りない項目</h4>${gaps.length ? gaps.map(w => `<p class="note" style="color:#c00">⚠ ${esc(w)}</p>`).join('') : '<p>受給者証番号・市町村番号・氏名カナはそろっています。</p>'}
      <h4>要件チェック</h4>${chk.length ? '' : '<p>気になる点はありません。</p>'}${[...nm.map(n => `${n}：マスタがないので入れていません`), ...r.warn, ...exp, ...chk].map(w => `<p class="note" style="color:#c00">⚠ ${esc(w)}</p>`).join('')}
      <p class="note">作ったファイルは、取込送信ソフトで読み込んで、エラーと金額を確かめてください（国保連への送信は会長が行います）。そろったら「会長へ送る」を押してください。</p>`; }
  catch (e) { out.textContent = e.message; }
}

// ===== 個別支援計画：レオの実際の流れ（作成マニュアル 2026年10月版・レオ個別支援計画ボットの手順）に合わせた「いまどこ？」画面 =====
// 管理表の一覧。行の手直しは #leo/plan?edit=児童名 → 管理表の行を直す。保護者への送付は児発管がLINE 1対1で行う。
const PLAN_LINKS = {
  管理表: 'gl:g15',
  アンケート: 'gl:g16',
  同意リンク一覧: 'gl:g17',
  計画フォルダ: 'gl:g18',
  記録フォルダ: 'gl:g19',
};
const JP_HOLIDAYS = new Set(['2026-01-01','2026-01-12','2026-02-11','2026-02-23','2026-03-20','2026-04-29','2026-05-03','2026-05-04','2026-05-05','2026-05-06','2026-07-20','2026-08-11','2026-09-21','2026-09-22','2026-09-23','2026-10-12','2026-11-03','2026-11-23',
  '2027-01-01','2027-01-11','2027-02-11','2027-02-23','2027-03-21','2027-03-22','2027-04-29','2027-05-03','2027-05-04','2027-05-05','2027-07-19','2027-08-11','2027-09-20','2027-09-23','2027-10-11','2027-11-03','2027-11-23']);
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const isOff = d => d.getDay() === 0 || d.getDay() === 6 || JP_HOLIDAYS.has(ymd(d));
const prevWork = d => { const x = new Date(d); do x.setDate(x.getDate() - 1); while (isOff(x)); return x; };
// plan_tools.py dates と同じ：期間＝開始月1日〜6か月目の末日。本案＝1日（土日祝なら直前の平日）、会議・原案・アセスメントはその前の平日に1日ずつ
function planDates(y, m) {
  const start = new Date(y, m - 1, 1), end = new Date(y, m + 5, 0), honan = isOff(start) ? prevWork(start) : start;
  const kaigi = prevWork(honan), genan = prevWork(kaigi), assess = prevWork(genan);
  return { start, end, honan, kaigi, genan, assess };
}
const md = d => `${d.getMonth() + 1}/${d.getDate()}（${'日月火水木金土'[d.getDay()]}）`;
// 管理表の列 → 10ステップのどこまで来たか
const PLAN_FLOW = [
  ['① 一覧メール', '自動', '毎月15日・28日 朝8時に、翌月に計画が始まる子の一覧が届く'],
  ['② LINEで2つ送る', '児発管', 'アンケート（共通リンク）＋その子のモニタリング記録PDF をLINE 1対1で', ['アンケート', '記録フォルダ']],
  ['③ 保護者が回答', '保護者', '回答日は管理表に自動で入る'],
  ['④ 下書きができる', '自動', 'ボットが 前回計画＋今期のモニタリング記録＋回答 から、アセスメント・原案・会議録・本案の4つを1つのドキュメントに', ['計画フォルダ']],
  ['⑤ 確認・修正 →「計画書作成」＝済', '児発管', '済は手で（ここだけ自動ではない）', ['計画フォルダ', '管理表']],
  ['⑥ 原案の同意', '児発管→保護者', '原案用の同意リンクをLINE 1対1で。届くと「原案署名」が自動で済', ['同意リンク一覧']],
  ['⑦ 担当者会議', '会議', '原案の同意のあと。児発管・保育士、場所レオ。内容は下書きの会議録で直す'],
  ['⑧ 本案の同意', '児発管→保護者', '本案用の同意リンクをLINE 1対1で。届くと「本案署名」が自動で済、次の期の行ができる', ['同意リンク一覧']],
  ['⑨ 計画スタート', '自動', '計画期間6か月。業務日誌Q列「活動記録」が次のモニタリング記録のもと'],
];
function planStage(r) {
  if (r['本案署名'] === '済') return 8;
  if (r['原案署名'] === '済') return 6;      // 会議 → 本案の同意 待ち
  if (r['計画書作成'] === '済') return 5;    // 原案の同意 待ち
  if (r['フォーム回答日']) return 3;         // 下書き → 確認 待ち
  return 1;                                 // アンケート送付・回答 待ち
}
const PLAN_DEMO_ROWS = [
  { 児童名: '児童A', 現在の期: '2期', 現在の計画期間: '2026年5月〜2026年10月', 次期開始月: '2026年11月', フォーム送付目安日: '2026/10/15', フォーム回答日: '', 計画書作成: '未', 原案署名: '未', 本案署名: '未', 備考: '', _track: { child: '児童A', term_no: 2, period_from: '2026-05-01', period_to: '2026-10-31', next_start: '2026-11-01' } },
  { 児童名: '児童B', 現在の期: '1期', 現在の計画期間: '2026年5月〜2026年10月', 次期開始月: '2026年11月', フォーム送付目安日: '2026/10/15', フォーム回答日: '2026/10/12', 計画書作成: '済', 原案署名: '未', 本案署名: '未', 備考: '', _track: { child: '児童B', term_no: 1, period_from: '2026-05-01', period_to: '2026-10-31', next_start: '2026-11-01' } },
  { 児童名: '児童C', 現在の期: '3期', 現在の計画期間: '2026年4月〜2026年9月', 次期開始月: '2026年10月', フォーム送付目安日: '至急', フォーム回答日: '2026/09/20', 計画書作成: '済', 原案署名: '済', 本案署名: '未', 備考: '（見本）会議日の調整中', _track: { child: '児童C', term_no: 3, period_from: '2026-04-01', period_to: '2026-09-30', next_start: '2026-10-01' } },
  { 児童名: '児童D', 現在の期: '1期', 現在の計画期間: '2026年10月〜2027年3月', 次期開始月: '2027年4月', フォーム送付目安日: '2027/03/15', フォーム回答日: '2026/09/18', 計画書作成: '済', 原案署名: '済', 本案署名: '済', 備考: '', _track: { child: '児童D', term_no: 1, period_from: '2026-10-01', period_to: '2027-03-31', next_start: '2027-04-01' } },
];
// ===== ⑤ 個別支援計画（ポータル内で作る）：保護者アンケート → 職員モニタリング → 4書類（アセスメント・原案・会議録・本案）→ 同意（原案→会議→本案） =====
const PLAN_STEPS2 = ['保護者アンケート', '職員モニタリング', '下書き（4書類）', '確認・計画書作成＝済', '原案の同意', '担当者会議', '本案の同意'];
const reiwa = d => `令和${d.getFullYear() - 2018}年${d.getMonth() + 1}月${d.getDate()}日`;
const isoD = d => ymd(d);
function planSkeleton(name, n, d) {
  const [sei, mei] = String(name).split(/\s+/), nm = `${sei}　${mei || ''}`, per = `${reiwa(d.start)} 〜 ${reiwa(d.end)}`;
  const five = big => ['1.健康・生活', '2.運動・感覚', '3.認知・行動', '4.言語・コミュニケーション', '5.人間関係・社会性'].map(x => `${x}\n目標：\n支援：`).join('\n\n');
  return {
    assessment: `#T アセスメントシート\n#R 作成日：${reiwa(d.assess)}\n#R 【利用者名】${nm}\n#R 【作成者】児童発達支援管理責任者 ${gl('name:jihatsukan','【児発管氏名】')}\n\n【基本情報・背景】\n\n【現在の状況と課題】\n・健康・生活\n\n・運動・感覚\n\n・認知・行動\n\n・言語・コミュニケーション\n\n・人間関係・社会性\n\n【保護者の意向】\n・`,
    genan: `#T 個別支援計画書（原案）\n#R 【利用者名】${nm}\n#R 【作成日】${reiwa(d.genan)}\n#R 【計画期間】${per}\n#R 【作成者】児童発達支援管理責任者 ${gl('name:jihatsukan','【児発管氏名】')}\n\n【 総合的な援助の方針 】\n\n【長期目標】\n\n【短期目標と支援内容】\n${five()}\n\n\n#R 同意フォームにて同意（${reiwa(d.genan)}）`,
    kaigi: `#T 個別支援計画策定に係る担当者会議録\n#R 【利用者名】${nm}\n#R 開催日：${reiwa(d.kaigi)}\n#R 場所：レオ\n#R 参加者：${gl('name:jihatsukan','【児発管氏名】')}（児発管）、${gl('name:hoiku1','【保育士氏名】')}（保育士）、${gl('name:hoiku2','【保育士氏名】')}（保育士）\n\n【会議の要旨】\n児発管より、\n保育士より、\n保育士より、\n結論として、`,
    honan: `#T 個別支援計画書（第${n}期）\n#R 【利用者名】${nm}\n#R 【作成日】${reiwa(d.honan)}\n#R 【計画期間】${per}\n#R 【作成者】児童発達支援管理責任者 ${gl('name:jihatsukan','【児発管氏名】')}\n\n【 総合的な援助の方針 】\n\n【長期目標】\n\n【短期目標と支援内容】\n${five()}\n\n\n#R 同意フォームにて同意（${reiwa(d.honan)}）` };
}
const markupHtml = t => esc(t || '').split('\n').map(l => l.startsWith('#T ') ? `<h2 style="text-align:center">${l.slice(3)}</h2>` : l.startsWith('#R ') ? `<div style="text-align:right">${l.slice(3)}</div>` : `<div>${l || '&nbsp;'}</div>`).join('');
const plainText = t => String(t || '').replace(/^#[TR] /gm, '');
const PLAN_DEMO_DB = { plans: [{ id: 1, child: '児童B', term_no: 2, start_on: '2026-11-01', end_on: '2027-04-30', assess_on: '2026-10-27', genan_on: '2026-10-28', kaigi_on: '2026-10-29', honan_on: '2026-10-30',
    assessment: null, genan: null, kaigi: null, honan: null, plan_made: false, genan_consent_at: null, honan_consent_at: null, verified: true },
  { id: 2, child: '児童A', term_no: 2, start_on: '2026-05-01', end_on: '2026-10-31', imported_from: '（見本）既存の計画書ドキュメント', verified: true, note: '実際の期間：令和8年5月8日〜令和8年11月7日。元：Googleドキュメント（4書類に分けて取り込み）', honan: '#T 個別支援計画書（第2期）\n【長期目標】\n生活の中で、自分からやってみようとする。（見本）\n【短期目標と支援内容】\n1.健康・生活\n目標：排泄のあと、衣服を自分で整える。（見本）\n支援：一緒に確かめる。\n\n2.運動・感覚\n目標：戸外で体を動かして遊びきる。（見本）\n支援：鬼ごっこ。\n\n3.認知・行動\n目標：うまくいかないとき、もう一度やってみる。（見本）\n支援：できたことを伝える。\n\n4.言語・コミュニケーション\n目標：困ったことを言葉で伝える。（見本）\n支援：そばで言葉を添える。\n\n5.人間関係・社会性\n目標：集団の中で順番を守って遊ぶ。（見本）\n支援：待つ場面を作る。\n', plan_made: true, genan_consent_at: '2026-04-28', honan_consent_at: '2026-04-30' }],
  mon: [{ child: '児童B', term: '第2期', answers: { grade: '小1', adl: 3, body: 4, emo: 2, env: 3, comm: 3, social: 2, wish: '（見本）友だちとの関わりを増やしたい' }, submitted_at: '2026-10-12' }],
  staff: [{ child: '児童B', term: '第2期', period_from: '2026-03-01', period_to: '2026-08-31', text: '（見本）5/1〜10/14 の活動記録から：公園で鬼ごっこ…', source: '自動（簡易）' },
    { id: 11, child: '児童A', term: '第3期', period_from: '2026-05-01', period_to: '2026-10-31', text: '（見本）公園で鬼ごっこ。友だちに順番をゆずれた。おやつは完食。', source: '手入力', made_at: '2026-11-01T00:00:00+09:00' }] };
PLAN_DEMO_DB.sends = [{ kind: 'mon', child: '児童C', term: '第5期', sent_at: '2026-10-03T10:00:00+09:00', via: 'ポータル' }, { kind: 'doui', child: '児童B', term: '第2期', plan_id: 1, doc: '原案', sent_at: '2026-10-05T10:00:00+09:00', via: 'ポータル' }, { kind: 'doui', child: '児童B', term: '第2期', plan_id: 1, doc: '原案', sent_at: '2026-10-11T10:00:00+09:00', via: 'ポータル' }];
PLAN_DEMO_DB.clinks = [];
// 管理表：ポータルの leo_plan_track（児童1行）を読む。空・取得失敗のときは従来の sheetRows('keikaku') に戻す（読み取りだけ。シートへは書き戻さない）
const ymj = d => { const [y, m] = String(d).split('-'); return `${y}年${+m}月`; };
const slashD = d => d ? String(d).replace(/-/g, '/') : '';
const trackToRow = t => ({ 児童名: t.child, 現在の期: `${t.term_no}期`, 現在の計画期間: t.period_from && t.period_to ? `${ymj(t.period_from)}〜${ymj(t.period_to)}` : '', 次期開始月: t.next_start ? ymj(t.next_start) : '',
  フォーム送付目安日: t.survey_due ? slashD(t.survey_due) : '至急', フォーム回答日: slashD(t.survey_answered_at), 計画書作成: t.plan_made ? '済' : '未', 原案署名: t.genan_consent_at ? '済' : '未', 本案署名: t.honan_consent_at ? '済' : '未', 備考: t.note || '', 根拠資料: t.source_ref || '', _track: t });
async function trackRows() {
  try { const t = await sb('leo_plan_track?order=next_start,child'); if (t.length) return t.map(trackToRow); } catch (e) { }
  return sheetRows('keikaku');
}
let PLAN_OPEN = '';
/* plan-cycle:start */
function planNormName(s) { return String(s || '').replace(/[\s\u3000]/g, ''); }
function planTermNo(term) {
  const s = String(term || '').replace(/[０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
  const m = s.match(/(\d+)\s*期/);
  return m ? +m[1] : null;
}
// 記録の期に書いてある期の数字を全部。ふつうは1つ（第4期）。「第4期・第5期」のように並べて書くと、どちらの期のカードでも使う（前の期のアンケートを次の期にも使うとき）。
function planTermNos(term) {
  const s = String(term || '').replace(/[０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
  return [...s.matchAll(/(\d+)\s*期/g)].map(m => +m[1]);
}
// カードに出している期と、同じ期の記録だけを使う。ひとつ前の期の回答は借りない（期の数字が先に進んだときは、管理表の現在の期を戻す）。
// ただし記録の期に「第4期・第5期」と両方書いてあるときだけ、両方の期のカードで使う。
function planExactTerm(list, name, term) {
  const norm = planNormName(name), want = planTermNo(term);
  if (want == null) return null;
  const hit = (list || []).filter(x => x && planNormName(x.child) === norm && planTermNos(x.term).includes(want));
  hit.sort((a, b) => String(b.submitted_at || '').localeCompare(String(a.submitted_at || '')));
  return hit[0] || null;
}
function planPeriodPast(periodTo, today) {
  if (!periodTo || !today) return false;
  const end = new Date(String(periodTo).slice(0, 10) + 'T00:00:00+09:00');
  return !isNaN(end.getTime()) && end < today;
}
// 急ぎの欄に出すか。期の数字はここでは足さない。
function planCardFlags({ st, start, periodTo, today, waiting, answered, active }) {
  const on = active !== false && st < 7;
  const startPast = !!(on && start && start < today);
  const periodPast = !!(on && planPeriodPast(periodTo, today));
  const over = startPast || periodPast;
  // 急ぎに出すのは、更新月（次期の開始月）の1か月前の1日から。例：1月開始なら12/1から。
  const soon = !!(on && start && !over && today >= new Date(start.getFullYear(), start.getMonth() - 1, 1));
  const urgent = !!(on && (over || soon || waiting || answered));
  return { startPast, periodPast, over, soon, urgent };
}
/* plan-cycle:end */
// 保護者アンケート（保護者用モニタリングアンケート）の設問。順番と文言は hogosha.html の MON（現行Googleフォームの設問）と同じ。評価は1〜5
const MON_QS = [['grade', '現在の学年/年齢'],
  ['adl', 'ADL（日常生活動作）の自立度'], ['body', '身体のコントロールと感覚の安定'], ['free1', '自由記述欄'],
  ['emo', '情緒の安定と自己統制'], ['env', '環境への適応と理解'], ['free2', '自由記述欄'],
  ['comm', '意思疎通と自己表現'], ['social', '対人関係と集団適応'], ['free3', '自由記述欄'],
  ['change', '直近6ヶ月の顕著な変容（成長や新たな課題）'], ['wish', '家庭での困りごと・次期支援計画への要望']];
// 個別支援計画のカード「1. 保護者アンケート」：回答日と、設問ごとの答えを全部出す（切らない。空の答えは出さない。改行はそのまま）
function planMonSurveyHtml(mon) {
  const a = mon && mon.answers && typeof mon.answers === 'object' && !Array.isArray(mon.answers) ? mon.answers : {};
  const txt = v => v == null ? '' : Array.isArray(v) ? v.map(txt).filter(Boolean).join('、') : typeof v === 'object' ? '' : String(v).replace(/\r\n?/g, '\n').trim();
  const known = new Set(MON_QS.map(([k]) => k));
  const qs = [...MON_QS, ...Object.keys(a).filter(k => !known.has(k)).map(k => [k, k])];
  const items = qs.map(([k, l]) => [l, txt(a[k])]).filter(([, v]) => v !== '')
    .map(([l, v]) => `<div style="margin:8px 0 0;padding:6px 8px;background:#fafafa;border-left:3px solid #e8833a;border-radius:4px;overflow-wrap:anywhere;word-break:break-word"><div style="font-weight:bold">${esc(l)}</div><div style="white-space:pre-wrap;margin-top:2px">${esc(v)}</div></div>`).join('');
  const d = mon && mon.submitted_at ? new Date(mon.submitted_at) : null;
  const date = d && !isNaN(d) ? d.toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' }) : '';
  return `<p style="margin-bottom:4px"><small>回答 ${esc(date)}</small></p>${items ? `<details open style="margin:4px 0 8px"><summary style="cursor:pointer;color:#36c">アンケートを全部見る</summary>${items}</details>` : '<p class="note" style="margin-top:0">答えの中身は入っていません。</p>'}`;
}
async function planData() {
  if (DEMO) return { rows: PLAN_DEMO_ROWS, ...PLAN_DEMO_DB };
  const [rows, plans, links, ans, staff] = await Promise.all([trackRows(), sb('leo_plans?order=child,term_no'), sb('leo_mon_links?select=token,child,term').catch(() => []),
    sb('leo_mon_answers?order=submitted_at.desc').catch(() => []), sb('leo_staff_mon').catch(() => [])]);
  const [sends, clinks, afs, cas] = await Promise.all([sb('leo_link_sends?order=sent_at').catch(() => []), sb('leo_plan_consent_links?select=token,plan_id,doc,used_at,expires_at&order=link_id').catch(() => []),
    sb('leo_af_subs?select=child,status,created_at&order=id.desc').catch(() => []), sb('leo_child_assess?select=name').catch(() => [])]);
  const [skids, sbirth] = await Promise.all([sb('leo_children?select=name,kind,birth_date').catch(() => sb('leo_children?select=name,kind').catch(() => [])), sb('leo_child_assess?select=name,birth:data->>birth').catch(() => [])]);
  planSchoolSet(skids, sbirth);
  const L = Object.fromEntries(links.map(l => [l.token, l]));
  // 初回（第1期）は保護者アンケートの代わりにアセスメントシート。保護者の送信（却下以外）か、反映済みのアセスメントがあれば回答あり
  const assess = [...afs.filter(x => x && x.status !== 'rejected').map(x => ({ child: x.child, at: x.created_at })), ...cas.map(x => ({ child: x.name, at: '' }))];
  return { rows, plans, links, sends, clinks, staff, assess, mon: ans.map(a => ({ ...L[a.token], answers: a.answers, submitted_at: a.submitted_at })) };
}
// 担当者会議録の本文にある「開催日」を読む。令和X年M月D日・YYYY年M月D日・YYYY/M/D・YYYY-M-D（全角数字・全角の区切りも可）。読めなければ null
function planKaigiHeldDate(text) {
  const z = String(text || '').replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/／/g, '/').replace(/－|ー|−/g, '-');
  const m = z.match(/開催日\s*[:：]\s*(?:(令和|平成)\s*(元|\d{1,2})|(\d{4}))\s*[年\/-]\s*(\d{1,2})\s*[月\/-]\s*(\d{1,2})\s*日?/);
  if (!m) return null;
  const n = m[2] === '元' ? 1 : +m[2];
  const y = m[1] === '令和' ? 2018 + n : m[1] === '平成' ? 1988 + n : +m[3], mo = +m[4], da = +m[5];
  const dt = new Date(y + '-' + String(mo).padStart(2, '0') + '-' + String(da).padStart(2, '0') + 'T00:00:00+09:00');
  if (isNaN(dt) || dt.getMonth() + 1 !== mo || dt.getDate() !== da) return null;
  return dt;
}
// 進み具合に使う会議日：会議録の開催日 → kaigi_on → 自動計算の d.kaigi
function planKaigiDate(p, d) {
  const held = p ? planKaigiHeldDate(p.kaigi) : null;
  if (held) return held;
  const on = p && /^\d{4}-\d{2}-\d{2}/.test(String(p.kaigi_on || '')) ? new Date(String(p.kaigi_on).slice(0, 10) + 'T00:00:00+09:00') : null;
  if (on && !isNaN(on)) return on;
  return d ? d.kaigi : null;
}
// 個別支援計画（管理）の児童1人分。カードの赤い行（act）と、開始月・期間の急ぎ（flags）はここだけ。画面のボタンや文面は変えない。
function planChildStatus(r, D0, LEFT, tday, t) {
  const N = s => String(s || '').replace(/\s/g, '');
  const name = r['児童名'], m = String(r['次期開始月'] || '').match(/(\d{4})年(\d{1,2})月/);
  const trackStart = r._track && r._track.next_start ? String(r._track.next_start).slice(0, 10) : '';
  const d = /^\d{4}-\d{2}-\d{2}$/.test(trackStart) ? planDatesFromStart(trackStart, name) : (m ? planCutForSchool(planDates(+m[1], +m[2]), name) : null);
  const gone = leftDone(LEFT, name, tday), ldate = leftOnOf(LEFT, name);
  const nextIso = d ? isoD(d.start) : '', leavingBeforeNext = !!(ldate && nextIso && nextIso > ldate);
  // カードの期は「いま作っている次の期」＝現在の期+1。次期開始月が過ぎても、ここでは期を足さない。
  // term_no 0 は利用前（leo_new_child_track）。このときは第1期（初回の計画）を作る。
  const cur = parseInt(String(r['現在の期']).replace(/\D/g, ''), 10);
  const curN = Number.isFinite(cur) ? cur : 0, n = curN + 1, term = `第${n}期`;
  const firstPlan = curN === 0 || n === 1;
  const p = D0.plans.find(x => N(x.child) === N(name) && Number(x.term_no) === n), now = D0.plans.find(x => N(x.child) === N(name) && Number(x.term_no) === curN);
  const firstAssess = firstPlan ? (D0.assess || []).find(x => x && N(x.child) === N(name)) : null;
  const mon = planExactTerm(D0.mon, name, term) || (firstAssess ? { child: name, term, submitted_at: firstAssess.at, via: 'アセスメントシート' } : null);
  const sm = planExactTerm(D0.staff, name, term);
  const ago = x => Math.floor((t - new Date(new Date(x).toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' }) + 'T00:00:00+09:00')) / 864e5);
  const wait = [];
  const pend = (label, list, kind, doc) => { if (!list.length) return; const f = list[0], l = list[list.length - 1];
    wait.push({ label, days: ago(f.sent_at), n: list.length, last: l.sent_at, via: l.via, arg: `'${kind}','${esc(name)}','${l.term || term}',${l.plan_id || 0},'${doc || ''}'` }); };
  const S = (D0.sends || []).filter(x => N(x.child) === N(name));
  const honanDone = !!(p && p.honan_consent_at) || r['本案署名'] === '済';
  const honanSent = honanDone || !!(p && S.some(x => x.kind === 'doui' && x.plan_id === p.id && x.doc === '本案'));
  // 初回（term 0 / 第1期）はアセスメントだけで作る。保護者アンケートと職員モニタリングは、2回目以降の見直しのときだけ。
  // 本案を送った・同意した期は、アンケート未回答でも依頼を出さない。
  if (!firstPlan && !mon && !r['フォーム回答日'] && !honanSent) pend('保護者アンケート', S.filter(x => x.kind === 'mon' && x.term === term), 'mon');
  if (p && !p.genan_consent_at) pend('原案の同意', S.filter(x => x.kind === 'doui' && x.plan_id === p.id && x.doc === '原案'), 'doui', '原案');
  if (p && p.genan_consent_at && !p.honan_consent_at) pend('本案の同意', S.filter(x => x.kind === 'doui' && x.plan_id === p.id && x.doc === '本案'), 'doui', '本案');
  const monOk = firstPlan || !!mon || !!r['フォーム回答日'] || honanSent;
  const smOk = firstPlan || !!sm || honanSent;
  const kaigiDate = planKaigiDate(p, d);
  const done = [monOk, smOk, !!(p && p.genan && p.honan && p.assessment && p.kaigi), !!(p && p.plan_made), !!(p && p.genan_consent_at), honanSent || !!(p && p.genan_consent_at && kaigiDate && t >= kaigiDate), honanDone];
  const st = honanDone ? 7 : (done.indexOf(false) < 0 ? 7 : done.indexOf(false));
  const answered = !firstPlan && !!(mon || r['フォーム回答日']);
  const flags = planCardFlags({ st, start: d && d.start, periodTo: r._track && r._track.period_to, today: t, waiting: wait.length > 0, answered, active: !gone && !leavingBeforeNext });
  const W = wait[0], ds = x => x ? md(x) : '';
  let act = '';
  if (gone) act = `退所（${(ldate || '').replace(/-/g, '/')}）。記録は残しています`;
  else if (leavingBeforeNext && st < 7) act = `退所予定（${ldate.replace(/-/g, '/')}）。次の計画が始まる前に退所するため、急ぎの対象から外しています`;
  else if (st >= 7) act = '✅ 本案の同意まで済み。いまやることはありません';
  else if (st === 0) act = W ? `保護者アンケートの返事待ち（${W.days}日経過）` : '保護者アンケートのリンクを送る';
  else if (st === 1) act = '職員モニタリングを作る';
  else if (st === 2 && firstPlan && !p) act = firstAssess ? 'アセスメントから計画書を作る' : 'アセスメントのリンクを送る';
  else if (st === 2) act = p ? '計画書の4書類を確認する' : '計画書のひな形を作る';
  else if (st === 3) act = '内容を確認して「計画書作成＝済」にする';
  else if (st === 4) act = W ? `原案の同意の返事待ち（${W.days}日経過）` : '原案を保護者に送る';
  else if (st === 5) act = `担当者会議を行う${kaigiDate ? '（' + ds(kaigiDate) + '）' : ''}。終わったら本案を送る`;
  else act = W ? `本案の同意の返事待ち（${W.days}日経過）` : '本案を保護者に送る';
  return { name, m, d, gone, ldate, nextIso, leavingBeforeNext, cur: curN, n, term, p, now, mon, sm, wait, done, st, answered, flags, W, act, key: N(name), firstPlan, firstAssess, honanDone, honanSent };
}
// 今日やることの計画欄。管理画面の急ぎ（開始月・期間・更新月の1か月前から・返事待ち・回答あり）だけ。完了・退所・退所前に次期が始まる子は出さない。
function planUrgencyLabel(flags) {
  if (flags.startPast) return '開始月を過ぎています';
  if (flags.periodPast) return '今の計画期間を過ぎています';
  return '';
}
function planHomeTodos(D0, LEFT, tday, t) {
  const rows = (D0.rows || []).filter(r => r && r['児童名'] && !String(r['児童名']).startsWith('※'));
  const out = [];
  for (const r of rows) {
    const s = planChildStatus(r, D0, LEFT, tday, t);
    if (s.gone || s.leavingBeforeNext || s.st >= 7 || !s.flags.urgent) continue;
    const late = planUrgencyLabel(s.flags);
    out.push([s.flags.over ? 0 : 1, '📝', `${esc(s.name)}さん　${esc(s.act)}`, '#leo/plan', late || '個別支援計画（管理）']);
  }
  return out;
}
LEO_VIEWS.plan = async function () {
  const [D0, LEFT] = await Promise.all([planData(), loadLeftIndex(), (!DEMO && canManage() && typeof dvList === 'function') ? dvList('レオ') : null]), rows = D0.rows.filter(r => r['児童名'] && !String(r['児童名']).startsWith('※')), tday = today(), t = new Date(tday + 'T00:00:00+09:00'), mg = canManage();
  const cards = rows.map(r => {
    const s = planChildStatus(r, D0, LEFT, tday, t);
    const name = s.name, d = s.d, gone = s.gone, leavingBeforeNext = s.leavingBeforeNext;
    const cur = s.cur, n = s.n, term = s.term, p = s.p, now = s.now, mon = s.mon, sm = s.sm, wait = s.wait, done = s.done, st = s.st, flags = s.flags, act = s.act;
    const waitHtml = () => wait.map(w => `<p style="background:${w.days >= 7 ? '#fde8e8' : '#fff8db'};padding:8px;border-radius:6px;margin:6px 0"><small>⏳ <b>${w.label}</b>：送って <b>${w.days}日</b>・返事なし（${w.n}回送付、最後 ${md(new Date(w.last))}・${esc(w.via)}）</small></p>`).join('');
    const over = flags.over;
    const key = s.key, open = PLAN_OPEN === key || (DEMO && /open=1/.test(location.search) && name === '児童B');
    const btn = (label, fn, dis) => `<button ${dis ? 'disabled' : ''} onclick="${fn}" style="display:block;width:100%;margin:6px 0;padding:12px;font-size:16px;border-radius:8px">${label}</button>`;
    const W = wait[0];
    const rb = (l, f, dis) => mg ? btn(l, f, dis) : '';
    let ab = '';
    if (gone || (leavingBeforeNext && st < 7) || st >= 7) { /* ボタンは出さない。赤い行の文面は planChildStatus */ }
    else if (st === 0) { if (W) { ab = rb('再送用にリンクをコピー', `planResend(${W.arg})`); } else { ab = rb('アンケートのリンクを作る（コピーしてLINEで送る）', `planLink('mon','${esc(name)}','${term}',0,'')`); } }
    else if (st === 1) { ab = rb('活動記録から作る', `staffMon('${esc(name)}','${term}',${cur})`); }
    else if (st === 2 && s.firstPlan && !p) { ab = s.firstAssess ? rb('アセスメントから計画書を作る', `planNew('${esc(name)}',${n},${d ? d.start.getFullYear() : ''},${d ? d.start.getMonth() + 1 : ''})`) : '<p><a href="#leo/shokai">初回利用でアセスメントのリンクを出す</a></p>'; }
    else if (st === 2) { if (p) { ab = btn('書類を開いて直す', `planEdit(${p.id})`); } else { ab = d ? rb('計画書を作る（ひな形）', `planNew('${esc(name)}',${n},${d.start.getFullYear()},${d.start.getMonth() + 1})`) : ''; } }
    else if (st === 3) { ab = rb('確認した（計画書作成＝済）', `planMade(${p.id})`, !(p.genan && p.honan)); }
    else if (st === 4) { if (W) { ab = rb('再送用にリンクをコピー', `planResend(${W.arg})`); } else { ab = rb('原案の同意リンクを作る', `planLink('doui','','',${p.id},'原案')`); } }
    else if (st === 5) { ab = rb('本案の同意リンクを作る', `planLink('doui','','',${p.id},'本案')`); }
    else { if (W) { ab = rb('再送用にリンクをコピー', `planResend(${W.arg})`); } else { ab = rb('本案の同意リンクを作る', `planLink('doui','','',${p.id},'本案')`); } }
    const linkAct = /リンク|コピー/.test(ab) && !/^<button disabled/.test(ab);
    const how = linkAct ? `<div style="background:#f4f7ff;border-radius:6px;padding:8px;margin:6px 0;font-size:15px">1. 下の青いボタンを押してコピー → 2. 公式LINEで<b>${esc(name)}</b>さんの保護者のトークに貼って送る</div>` : '';
    const stepNames = s.firstPlan ? ['アセスメント（初回）', '（初回は職員モニタリングなし）', '下書き（4書類）', '確認・計画書作成＝済', '原案の同意', '担当者会議', '本案の同意'] : PLAN_STEPS2;
    const checks = stepNames.map((lb, i) => `<div style="color:${done[i] ? '#2a7a2a' : i === st ? '#c00' : '#999'}">${done[i] ? '✔' : i === st ? '▶' : '・'} ${lb}</div>`).join('');
    const urgent = flags.urgent;
    const lateBadge = flags.startPast ? '　<span class="badge">開始月を過ぎています</span>' : flags.periodPast ? '　<span class="badge">今の計画期間を過ぎています</span>' : '';
    return { st, over, d, urgent, gone, key, wait: wait.map(w => ({ ...w, name, key })), html: `<div class="card" style="border-left:6px solid ${gone ? '#888' : st >= 7 ? '#3a3' : over ? '#d33' : urgent ? '#e6b800' : '#ccc'};padding:14px">
      <div style="font-size:17px"><b>${esc(name)}</b>${leftMark(LEFT, name, tday)}　<small>${term}${d ? `（${d.start.getFullYear()}/${md(d.start)}〜）` : ''}</small>${lateBadge}</div>
      ${!gone && planSchoolNote(d, name) ? `<p class="note" style="background:#eef6ff;padding:6px 8px;border-radius:6px;margin:6px 0">🎒 ${esc(planSchoolNote(d, name))}</p>` : ''}
      <div style="display:flex;gap:2px;margin:8px 0">${PLAN_STEPS2.map((_, i) => `<span style="flex:1;height:8px;border-radius:3px;background:${done[i] ? '#3a3' : i === st ? '#e6b800' : '#ddd'}"></span>`).join('')}</div>
      <div style="font-size:20px;font-weight:bold;margin:8px 0;color:${st >= 7 ? '#2a7a2a' : '#c00'}">${act}</div>
      ${how}${ab}
      <details style="margin-top:8px" ${open ? 'open' : ''} ontoggle="if(this.open)PLAN_OPEN='${key}'"><summary style="cursor:pointer;color:#36c">くわしく見る</summary>
        <div style="margin-top:8px;font-size:14px">${checks}</div>
        <div>${waitHtml()}
        
        ${d ? `<p><small>書類に入れる日付（作成者 ${gl('name:jihatsukan','【児発管氏名】')}）：アセスメント ${md(d.assess)}・原案 ${md(d.genan)}・担当者会議 ${md(d.kaigi)}・本案 ${md(d.honan)}</small></p>` : '<p class="note">管理表の「次期開始月」がありません。</p>'}
        <h4>今の計画（第${cur}期）</h4>${now ? `<p><small>${now.imported_from ? '取り込み元：' + esc(now.imported_from) : 'ポータルで作成'}${now.verified ? '　✅ 確認済' : '　<span class="badge">未確認</span>'}</small></p>${now.note ? `<p><small>${esc(now.note)}</small></p>` : ''}${btn('今の計画書を見る・印刷', `planPrint(${now.id})`)}` : '<p class="note">まだ取り込んでいません（未確認）。</p>'}
        <h4>1. ${s.firstPlan ? 'アセスメント（初回）' : '保護者アンケート'}</h4>${s.firstPlan ? `<p><small>初回の計画はアセスメント（保護者の願い6領域を含む）から作ります。保護者アンケートは2回目以降の見直し用です。</small></p>${s.firstAssess ? `<p><small>アセスメントの返事あり${s.firstAssess.at ? '（' + new Date(s.firstAssess.at).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' }) + '）' : ''}。<a href="#leo/assess">アセスメントを見る</a>　<a href="#leo/shokai">初回利用</a></small></p>` : '<p class="note">まだアセスメントの返事がありません。<a href="#leo/shokai">初回利用</a>からリンクを送れます。</p>'}` : mon && mon.via === 'アセスメントシート' ? `<p><small>初回なので、アセスメントシートの返事を保護者アンケートの回答としています${mon.submitted_at ? '（' + new Date(mon.submitted_at).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' }) + '）' : ''}。<a href="#leo/assess">アセスメントを見る</a></small></p>` : mon ? planMonSurveyHtml(mon) : '<p class="note">まだ回答がありません。</p>'}
        ${mg && !s.firstPlan ? btn('アンケートのリンクを作る（コピーしてLINEで送る）', `planLink('mon','${esc(name)}','${term}',0,'')`) : ''}
        <h4>2. 職員モニタリング</h4><p><a href="#leo/monitoring?child=${encodeURIComponent(name)}">モニタリングシートを開く</a></p>${sm ? `<details><summary>${esc(sm.source)}（タップで読む）</summary><p style="white-space:pre-wrap"><small>${esc(sm.text)}</small></p></details>` : '<p class="note">まだありません。</p>'}
        ${mg ? btn('活動記録から作る（この期）', `staffMon('${esc(name)}','${term}',${cur})`) : ''}
        <h4>3. 計画書（4書類）</h4>
        ${p ? `${btn('書類を開いて直す', `planEdit(${p.id})`)}${btn('印刷する', `planPrint(${p.id})`)}
          ${mg && s.firstPlan && !p.plan_made && !(p.genan && p.honan && p.assessment && p.kaigi) ? btn('アセスメントから本文を入れる', `planFillFromAssess(${p.id})`) : ''}
          ${mg && !p.plan_made ? btn('確認した（計画書作成＝済）', `planMade(${p.id})`, !(p.genan && p.honan)) : `<p><small>${p.plan_made ? '✅ 計画書作成＝済' : ''}</small></p>`}
          <h4>4. 同意（原案 → 担当者会議 → 本案）</h4>
          <p><small>原案：${p.genan_consent_at ? '✅ ' + new Date(p.genan_consent_at).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' }) : 'まだ'}／本案：${p.honan_consent_at ? '✅ ' + new Date(p.honan_consent_at).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' }) : 'まだ'}</small></p>
          ${mg ? btn('原案の同意リンクを作る', `planLink('doui','','',${p.id},'原案')`, !p.plan_made) + btn('本案の同意リンクを作る（原案の同意と会議のあと）', `planLink('doui','','',${p.id},'本案')`, !p.genan_consent_at) : ''}`
          : (mg && d ? btn(s.firstPlan ? `アセスメントから第${n}期の計画書を作る` : `第${n}期の計画書を作る（ひな形）`, `planNew('${esc(name)}',${n},${d.start.getFullYear()},${d.start.getMonth() + 1})`) : '<p class="note">まだありません。</p>')}
        ${mg && !DEMO && typeof dvCell === 'function' && dvCell('レオ', name, name) ? `<h4>5. 書類の控え（保護者がいつでも見られるページ）</h4><p><small>同意済みの個別支援計画（本案・過去の期も）と、署名済みの契約書・重要事項説明書を、保護者がいつでも見られます（見るだけ・期限なし）。リンクは児童ごとに1つです。</small></p>${dvCell('レオ', name, name)}` : ''}
        <div id="pm_${key}"></div></div>
      </details></div>` };
  }).sort((a, b) => (a.st >= 7) - (b.st >= 7) || b.over - a.over || (a.d?.start || 0) - (b.d?.start || 0));
  const live = cards.filter(c => !c.gone), leftCards = cards.filter(c => c.gone);
  return `<h3>個別支援計画</h3>${demoNote()}
    ${live.filter(c => c.urgent).map(c => c.html).join('') || '<p class="note">いま急ぎの子はいません。</p>'}${live.some(c => !c.urgent) ? `<details style="margin-top:10px" ${live.some(c => !c.urgent && PLAN_OPEN === c.key) ? 'open' : ''}><summary style="cursor:pointer;font-weight:bold">いま急ぎではない子（${live.filter(c => !c.urgent).length}人）</summary>${live.filter(c => !c.urgent).map(c => c.html).join('')}</details>` : ''}${leftCards.length ? `<details style="margin-top:10px" ${leftCards.some(c => PLAN_OPEN === c.key) ? 'open' : ''}><summary style="cursor:pointer;font-weight:bold">退所した児童（${leftCards.length}人・記録は残しています）</summary>${leftCards.map(c => c.html).join('')}</details>` : ''}${cards.length ? '' : '<p>管理表の行がありません。</p>'}${mg ? trackEditList(rows) : ''}<div id="plan_editor"></div>`;
};
// 管理表の行を直す（児発管・管理者・事務）。ポータルの表だけを直す。Googleの管理表へは書き戻さない
function trackEditList(rows) {
  const tr = rows.filter(r => r._track);
  if (!tr.length) return '';
  return `<details style="margin-top:14px"><summary style="cursor:pointer;font-weight:bold">管理表の行を直す（${tr.length}人）</summary><p class="note">ここで直すのはポータルの管理表だけです。Googleの管理表は変わりません（11/1までは両方が動きます）。カードに出る期は、ここの「現在の期」のひとつ先です。次期開始日が、カードの開始日です。日付が過ぎただけでは期は進みません。</p>
    ${tr.map(r => `<p style="margin:6px 0"><button onclick="trackEdit('${esc(r.児童名)}')" style="padding:8px 12px">${esc(r.児童名)}</button> <small>${esc(r.現在の期)}・${esc(r.現在の計画期間)}</small></p>`).join('')}</details>`;
}
const TRACK_FIELDS = [['term_no', '現在の期（数字）', 'number'], ['period_from', '計画期間 開始', 'date'], ['period_to', '計画期間 終了', 'date'], ['next_start', '次期開始日（1日）', 'date'], ['survey_due', 'アンケート送付目安日（空＝至急）', 'date'],
  ['survey_answered_at', 'アンケート回答日', 'date'], ['genan_date', '原案の予定日', 'date'], ['kaigi_date', '会議の予定日', 'date'], ['honan_date', '本案の予定日', 'date']];
async function trackEdit(name) {
  if (DEMO) { $('plan_editor').innerHTML = '<div class="card"><p class="note">見本モードなので保存しません。本番では、この欄で「現在の期」と「次期開始日」を直せます。</p></div>'; $('plan_editor').scrollIntoView(); return; }
  const t = (await sb(`leo_plan_track?child=eq.${encodeURIComponent(name)}`))[0]; if (!t) return;
  $('plan_editor').innerHTML = `<div class="card"><h3>${esc(t.child)}　管理表の行</h3>
    ${TRACK_FIELDS.map(([k, l, ty]) => `<label style="display:block;margin:6px 0"><small>${l}</small><br><input id="te_${k}" type="${ty}" value="${esc(t[k] ?? '')}" style="font-size:16px;padding:6px"></label>`).join('')}
    <label style="display:block;margin:6px 0"><input id="te_plan_made" type="checkbox" ${t.plan_made ? 'checked' : ''}> 計画書作成＝済</label>
    <p class="note">原案・本案の同意日は、保護者の同意ページから自動で入ります（ここでは直しません）。</p>
    <label style="display:block;margin:6px 0"><small>備考</small><br><textarea id="te_note" rows="4" style="width:100%;box-sizing:border-box;font-size:15px">${esc(t.note || '')}</textarea></label>
    <button onclick="trackSave('${esc(t.child)}')">保存</button><div id="te_msg"></div></div>`;
  $('plan_editor').scrollIntoView();
}
async function trackSave(name) {
  if (DEMO) { $('te_msg').textContent = '見本モードなので保存しません。'; return; }
  const b = { plan_made: $('te_plan_made').checked, note: $('te_note').value.trim() || null };
  for (const [k, , ty] of TRACK_FIELDS) { const v = $('te_' + k).value; b[k] = v === '' ? null : ty === 'number' ? +v : v; }
  if (!b.term_no) { $('te_msg').textContent = '期を入れてください。'; return; }
  if (b.next_start && !/-01$/.test(b.next_start)) { $('te_msg').textContent = '次期開始日は1日にしてください。'; return; }
  try { await sb(`leo_plan_track?child=eq.${encodeURIComponent(name)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(b) }); renderLeoView('plan'); } catch (e) { $('te_msg').textContent = e.message; }
}
function planWaitList(cards) {
  const w = cards.flatMap(c => c.wait).sort((a, b) => b.days - a.days);
  if (!w.length) return '';
  return `<div class="card" style="border-left:6px solid #d33"><b>返事待ちの家庭</b><p class="note">リンクを送ってからの日数です（7日以上は赤）。名前をタップするとその子の欄が開きます。</p>
    ${w.map(x => `<p style="margin:6px 0;cursor:pointer" onclick="PLAN_OPEN='${x.key}';renderLeoView('plan')"><span style="display:inline-block;min-width:3.5em;font-weight:bold;color:${x.days >= 7 ? '#c00' : '#a60'}">${x.days}日</span>${esc(x.name)}　<small>${x.label}（${x.n}回送付）</small></p>`).join('')}</div>`;
}
const pmsg = (name, t) => { const el = document.querySelector(`[id^="pm_${String(name).replace(/\s/g, '')}"]`) || $('plan_editor'); if (el) el.innerHTML = t; else alert(t); };
function planDatesFromStart(iso, child) {
  const raw = String(iso || '').slice(0, 10);
  const s = new Date(raw + 'T00:00:00');
  if (!raw || isNaN(s.getTime())) return planCutForSchool(planDates(new Date().getFullYear(), new Date().getMonth() + 1), child);
  const d = planDates(s.getFullYear(), s.getMonth() + 1);
  return planCutForSchool({ start: s, end: d.end, honan: d.honan, kaigi: d.kaigi, genan: d.genan, assess: d.assess }, child);
}
// 児発→放デイ（小学校入学）。SQLの leo_school_entry / leo_plan_term_end と同じ：4/1までの生まれは生年+6年、4/2以降は+7年の4/1に入学。
// 児発の子で、期の6か月の途中に入学の4/1が来るなら、その期は3/31まで。次の期は4/1から（そのあとは4/1・10/1）。
let PLAN_SCHOOL = {};   // 正規化した児童名 → { kind, entry: 'YYYY-04-01' }
function planSchoolEntry(birth) {
  const m = String(birth || '').replace(/[０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)).match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (!m) return '';
  const y = +m[1], md2 = (+m[2]) * 100 + (+m[3]);
  return `${y + (md2 <= 401 ? 6 : 7)}-04-01`;
}
function planSchoolSet(kids, assess) {
  const N = s => String(s || '').replace(/[\s\u3000]/g, ''), A = {};
  (assess || []).forEach(a => { if (a && a.birth) A[N(a.name)] = a.birth; });
  PLAN_SCHOOL = {};
  (kids || []).forEach(k => { if (k && k.name) PLAN_SCHOOL[N(k.name)] = { kind: k.kind || '', entry: planSchoolEntry(k.birth_date || A[N(k.name)]) }; });
}
function planSchoolOf(child) { return PLAN_SCHOOL[String(child || '').replace(/[\s\u3000]/g, '')] || null; }
function planCutForSchool(d, child) {
  const k = child ? planSchoolOf(child) : null;
  if (!d || !k || k.kind !== '児発' || !k.entry) return d;
  const e = new Date(k.entry + 'T00:00:00');
  if (d.start < e && e <= d.end) return { ...d, end: new Date(e.getFullYear(), 2, 31), school: k.entry };
  return d;
}
// カードに出す一言：この期で入学の4/1をまたぐ／この期が4/1（放デイ）から
function planSchoolNote(d, child) {
  const k = planSchoolOf(child);
  if (!d || !k || k.kind !== '児発' || !k.entry) return '';
  const y = k.entry.slice(0, 4);
  if (d.school) return `小学校入学のため、この期は${y}年3月31日まで。次の期は${y}年4月1日から放デイの計画です。`;
  if (isoD(d.start) === k.entry) return `${y}年4月1日から放デイ（小学校入学）。この期から放デイの計画です。4/1に利用者情報のサービス種別と受給者証を放デイに変えてください。`;
  return '';
}
function planAssessVal(data, k) { return String((data || {})[k] || '').trim(); }
function planAssessLines(data, pairs) {
  return (pairs || []).map(([k, lab]) => { const v = planAssessVal(data, k); return v ? `${lab}：${v}` : ''; }).filter(Boolean).join('\n');
}
// 初回の4書類を、保護者アセスメント（leo_child_assess.data）から埋める。空の欄は職員が書類画面で直す。
function planDocsFromAssess(name, n, d, data) {
  const sk = planSkeleton(name, n, d), v = k => planAssessVal(data, k);
  const bg = planAssessLines(data, [['name_kana', 'ふりがな'], ['birth', '生年月日'], ['school', '学校・園／学年'], ['guardian', '窓口の保護者'], ['family', '家族構成'], ['rel', '家族の様子'], ['diagnosis', '診断・障がい'], ['techo', '手帳'], ['agencies', 'これまで関わった機関'], ['visit_status', '通院'], ['meds_status', '服薬']]);
  const lifeNow = planAssessLines(data, [['allergy', 'アレルギー'], ['allergy_detail', 'アレルギーの詳細'], ['likes', '好きな食べ物'], ['dislikes', '嫌いな食べ物'], ['amount', '食べる量'], ['urine', '小便'], ['stool', '大便'], ['wipe', '自分で拭けるか'], ['handwash', '手洗い'], ['gargle', 'うがい'], ['dress', '着衣'], ['undress', '脱衣'], ['button', 'ボタン'], ['temp', '平熱'], ['health_other', '身体で心配なこと']]);
  const motorNow = planAssessLines(data, [['h_fall', '転びやすい'], ['h_joint', '関節がはずれやすい']]);
  const cogNow = planAssessLines(data, [['interest', '興味関心'], ['personality', '性格'], ['panic', 'パニック時の様子・切り替え'], ['other_msg', 'その他']]);
  const playNow = planAssessLines(data, [['play_home', '遊び方（自宅）'], ['play_out', '遊び方（自宅以外）']]);
  const wishLife = [v('wish_life'), v('wish_habit')].filter(Boolean).join('\n');
  const domains = [
    ['1.健康・生活', wishLife, lifeNow],
    ['2.運動・感覚', v('wish_motor'), motorNow],
    ['3.認知・行動', v('wish_cog'), cogNow],
    ['4.言語・コミュニケーション', v('wish_lang'), ''],
    ['5.人間関係・社会性', v('wish_human'), playNow]
  ];
  const five = domains.map(([title, wish, now]) => `${title}\n目標：${wish || ''}\n支援：`).join('\n\n');
  const parent = domains.map(([title, wish]) => wish ? `・${title}：${wish}` : '').filter(Boolean).join('\n');
  const nowTxt = domains.map(([title, , now]) => now ? `・${title}\n${now}` : `・${title}`).join('\n\n');
  const policy = '初回の計画です。保護者の願い（アセスメント）に沿って、安心して過ごせるよう支援します。' + (v('personality') ? `\n本人の様子：${v('personality')}` : '');
  const longGoal = parent || '保護者の願いに沿って、生活と遊びの中でできることを少しずつ広げます。';
  return {
    assessment: sk.assessment.replace('【基本情報・背景】\n', `【基本情報・背景】\n${bg || ''}\n`).replace('【現在の状況と課題】\n・健康・生活\n\n・運動・感覚\n\n・認知・行動\n\n・言語・コミュニケーション\n\n・人間関係・社会性\n', `【現在の状況と課題】\n${nowTxt}\n`).replace('【保護者の意向】\n・', `【保護者の意向】\n${parent || '・'}`),
    genan: sk.genan.replace('【 総合的な援助の方針 】\n', `【 総合的な援助の方針 】\n${policy}\n`).replace('【長期目標】\n', `【長期目標】\n${longGoal}\n`).replace(['1.健康・生活', '2.運動・感覚', '3.認知・行動', '4.言語・コミュニケーション', '5.人間関係・社会性'].map(x => `${x}\n目標：\n支援：`).join('\n\n'), five),
    kaigi: sk.kaigi.replace('【会議の要旨】\n児発管より、\n保育士より、\n保育士より、\n結論として、', '【会議の要旨】\n児発管より、初回の計画は保護者アセスメント（保護者の願い6領域を含む）を基に原案を作成した旨を説明。\n保育士より、\n保育士より、\n結論として、原案の内容で本案とする。'),
    honan: sk.honan.replace('【 総合的な援助の方針 】\n', `【 総合的な援助の方針 】\n${policy}\n`).replace('【長期目標】\n', `【長期目標】\n${longGoal}\n`).replace(['1.健康・生活', '2.運動・感覚', '3.認知・行動', '4.言語・コミュニケーション', '5.人間関係・社会性'].map(x => `${x}\n目標：\n支援：`).join('\n\n'), five)
  };
}
async function planLoadAssessData(name) {
  const N = s => String(s || '').replace(/\s/g, '');
  try {
    const rows = await sb(`leo_child_assess?select=name,data`);
    const hit = (rows || []).find(x => N(x.name) === N(name));
    return hit && hit.data ? hit.data : null;
  } catch (e) { return null; }
}
async function planNew(name, n, y, m, opt) {
  opt = opt || {};
  let d = y && m ? planDates(+y, +m) : null;
  if (DEMO) { pmsg(name, '<p class="note">見本モードなので作りません。</p>'); return; }
  try {
    if (Number(n) === 1) {
      const rows = await trackRows().catch(() => []);
      const r = (rows || []).find(x => String(x['児童名'] || '').replace(/\s/g, '') === String(name || '').replace(/\s/g, ''));
      const startIso = r && r._track && r._track.next_start;
      if (startIso) d = planDatesFromStart(startIso);
    }
    if (!d) d = planDates(+y, +m);
    d = planCutForSchool(d, name);
    let sk = planSkeleton(name, n, d);
    if (Number(n) === 1) {
      const data = await planLoadAssessData(name);
      if (data) sk = planDocsFromAssess(name, n, d, data);
    }
    await sb('leo_plans', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ child: name, term_no: n, start_on: isoD(d.start), end_on: isoD(d.end),
      assess_on: isoD(d.assess), genan_on: isoD(d.genan), kaigi_on: isoD(d.kaigi), honan_on: isoD(d.honan), imported_from: Number(n) === 1 ? 'ポータル（アセスメントから作成）' : null, ...sk }) });
    renderLeoView(opt.view || 'plan');
  } catch (e) { pmsg(name, esc(e.message)); }
}
async function planFillFromAssess(id, opt) {
  opt = opt || {};
  if (DEMO) { pmsg('', '<p class="note">見本モードなので作りません。</p>'); return; }
  try {
    const p = await planGet(id);
    if (!p) throw new Error('計画が見つかりません');
    if (p.plan_made) { pmsg(p.child, '<p class="note">計画書作成＝済のため、本文は上書きしません。書類を開いて直してください。</p>'); return; }
    const data = await planLoadAssessData(p.child);
    if (!data) { pmsg(p.child, '<p class="note">アセスメントの返事がまだないので、本文を埋められません。初回利用からリンクを送ってください。</p>'); return; }
    const d = p.start_on ? planDatesFromStart(p.start_on, p.child) : planCutForSchool(planDates(new Date().getFullYear(), new Date().getMonth() + 1), p.child);
    const sk = planDocsFromAssess(p.child, p.term_no, d, data);
    const body = {};
    ['assessment', 'genan', 'kaigi', 'honan'].forEach(k => { if (!String(p[k] || '').trim()) body[k] = sk[k]; });
    if (!Object.keys(body).length) { pmsg(p.child, '<p class="note">本文はもう入っています。書類を開いて直してください。</p>'); return; }
    if (!p.imported_from) body.imported_from = 'ポータル（アセスメントから作成）';
    await sb(`leo_plans?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(body) });
    renderLeoView(opt.view || 'plan');
  } catch (e) { pmsg('', esc(e.message)); }
}
async function planGet(id) { return DEMO ? PLAN_DEMO_DB.plans.find(p => p.id === id) : (await sb(`leo_plans?id=eq.${id}`))[0]; }
async function planEdit(id) {
  const p = await planGet(id), [y, m] = p.start_on.split('-').map(Number), sk = planSkeleton(p.child, p.term_no, planCutForSchool(planDates(y, m), p.child));
  const f = (k, l) => `<label><b>${l}</b><textarea id="pe_${k}" rows="14" style="width:100%;font-size:15px;box-sizing:border-box">${esc(p[k] || sk[k])}</textarea></label>`;
  $('plan_editor').innerHTML = `<div class="card"><h3>${esc(p.child)}　第${p.term_no}期</h3><p class="note">#T＝中央の見出し、#R＝右寄せの行。表や記号は使いません。${p.plan_made ? '<b>計画書作成＝済のため、ボットは上書きしません。</b>' : ''}</p>
    ${f('assessment', '① アセスメントシート')}${f('genan', '② 個別支援計画書（原案）')}${f('kaigi', '③ 担当者会議録')}${f('honan', `④ 個別支援計画書（第${p.term_no}期）`)}
    <button onclick="planSave(${id})">保存</button> <button onclick="planPrint(${id})">印刷</button><div id="pe_msg"></div></div>`;
  $('plan_editor').scrollIntoView();
}
async function planSave(id) {
  const b = Object.fromEntries(['assessment', 'genan', 'kaigi', 'honan'].map(k => [k, $('pe_' + k).value]));
  const held = planKaigiHeldDate(b.kaigi);
  if (held) b.kaigi_on = isoD(held); // 会議録の開催日を直したら、会議日（kaigi_on）も合わせる
  if (DEMO) { $('pe_msg').textContent = '見本モードなので保存しません。'; return; }
  try { await sb(`leo_plans?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(b) }); $('pe_msg').textContent = '保存しました。'; } catch (e) { $('pe_msg').textContent = e.message; }
}
async function planMade(id) {
  if (DEMO) { alert('見本モードなので保存しません'); return; }
  try { await sb(`leo_plans?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ plan_made: true }) }); renderLeoView('plan'); } catch (e) { alert(e.message); }
}
async function planPrint(id) {
  const p = await planGet(id), docs = p.imported_from && !p.genan ? [p.honan] : [p.assessment, p.genan, p.kaigi, p.honan];
  const w = window.open('', '_blank'); if (!w) { alert('ポップアップを許可してください'); return; }
  w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(p.child)} 第${p.term_no}期</title><style>body{font-family:"Hiragino Mincho ProN","Yu Mincho",serif;font-size:11pt;line-height:1.7;margin:20mm}h2{font-size:15pt}.pb{page-break-before:always}</style>` +
    docs.filter(Boolean).map((t, i) => `<div class="${i ? 'pb' : ''}">${markupHtml(t)}</div>`).join('') + '<script>setTimeout(()=>print(),300)<\/script>'); w.document.close();
}
// リンクのコピー：結果をボタンのすぐ下に必ず表示（成功＝緑、失敗＝URL欄を出して手でコピー）
// 個別支援計画の保護者向け案内（来月の利用予定と同じく、文章＋リンクをまとめてコピーする）
/* plan-line:start */
const PLAN_LINE_SIGN = 'レオ';
function planLineDue(fromYmd) {
  const base = fromYmd || (typeof today === 'function' ? today() : new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' }));
  const p = String(base).split('-').map(Number);
  const dt = new Date(Date.UTC(p[0], (p[1] || 1) - 1, (p[2] || 1) + 7));
  return `${dt.getUTCMonth() + 1}月${dt.getUTCDate()}日（${'日月火水木金土'[dt.getUTCDay()]}）`;
}
function planLineMsg(kind, url, doc) {
  const u = String(url || '').trim(), sign = PLAN_LINE_SIGN;
  if (kind === 'mon') return `こんにちは。
いつもレオをご利用いただき、ありがとうございます。
個別支援計画の更新時期となりました。
つきましては以下のアンケートへのご回答をお願いいたします。
お手数ですが、${planLineDue()}までにご回答いただけますと幸いです。
${u}
引き続き、お子様の成長のために取り組んでまいります。
よろしくお願いいたします。
${sign}`;
  if (kind === 'doui' && doc === '原案') return `こんにちは。
ご回答ありがとうございました。
原案の段階で「もっとこうしてほしい！」というご意見があれば、本計画に反映させていただきます。
ご確認いただき、この内容でよろしければ以下のフォームより確認連絡をお願いいたします。
${u}
ご意見があればこのLINEでお知らせください。
原案は薄めに作ってありまして、本案はもう少し内容を深めます。（それぞれ１〜２行増えるようなイメージです。）
よろしくお願いいたします。
${sign}`;
  if (kind === 'doui' && (doc === '本案' || !doc)) return `こんにちは。
個別支援計画の本案をお送りさせていただきます。
ご確認よろしくお願いいたします。
${u}
${sign}`;
  return u;
}
/* plan-line:end */
async function copyUrl(url) {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(url); return true; } } catch (e) { }
  try { const ta = document.createElement('textarea'); ta.value = url; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch (e) { return false; }
}
function copyBtnEl() { const e = window.event; return e && e.currentTarget && e.currentTarget.tagName === 'BUTTON' ? e.currentTarget : null; }
function copyNote(b, html, child) {
  if (!b) { pmsg(child || '', html); return; }
  let m = b.nextElementSibling; if (!m || !m.classList.contains('copymsg')) { m = document.createElement('div'); m.className = 'copymsg'; b.insertAdjacentElement('afterend', m); }
  m.innerHTML = html; m.scrollIntoView({ block: 'nearest' });
}
function copyResult(b, url, ok, child, extra) {
  const e = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  if (b) { if (!b.dataset.orig) b.dataset.orig = b.textContent; b.textContent = ok ? 'コピーしました ✔' : b.dataset.orig; clearTimeout(b._t); if (ok) b._t = setTimeout(() => { b.textContent = b.dataset.orig; }, 5000); }
  const multi = /\n/.test(String(url || ''));
  const preview = multi
    ? `<textarea readonly rows="10" onclick="this.select()" style="width:100%;box-sizing:border-box;font-size:14px;line-height:1.6;margin:6px 0">${e(url)}</textarea>`
    : (ok ? '' : `<input readonly value="${e(url)}" onfocus="this.select()" onclick="this.select()" style="width:100%;font-size:14px">`);
  const okHead = 'コピーしました。公式LINEの1対1トークに貼って送ってください。';
  const ngHead = multi
    ? '自動でコピーできませんでした。下の文を長押し（または選択）してコピーし、公式LINEの1対1トークに貼って送ってください。'
    : '自動でコピーできませんでした。下のリンクを長押し（または選択）してコピーし、公式LINEの1対1トークに貼って送ってください。';
  copyNote(b, ok ? `<p style="background:#e6f6e6;color:#1a6b1a;padding:10px;border-radius:6px;font-weight:bold;margin:6px 0">${okHead}</p>${preview}<p class="note">${extra || ''}</p>`
    : `<p style="background:#fde8e8;color:#b00;padding:10px;border-radius:6px;font-weight:bold;margin:6px 0">${ngHead}</p>${preview}<p class="note">${extra || ''}</p>`, child);
}
function copyError(b, msg, child) { copyNote(b, `<p style="background:#fde8e8;color:#b00;padding:10px;border-radius:6px;font-weight:bold;margin:6px 0">失敗しました：${String(msg).replace(/[<&]/g, '')}</p>`, child); }
function planHogoUrl(kind, tok) {
  return `${location.origin}${location.pathname.replace(/[^/]*$/, '')}hogosha.html?k=${kind}&t=${tok}`;
}
function planDemoUrl(kind, doc) {
  return `${location.origin}${location.pathname.replace(/[^/]*$/, '')}hogosha.html?k=${kind}&demo=1${doc ? '&doc=' + encodeURIComponent(doc) : ''}`;
}
async function planLink(kind, child, term, planId, doc) {
  const B = copyBtnEl();
  if (DEMO) {
    const text = planLineMsg(kind, planDemoUrl(kind, doc), doc);
    const ok = await copyUrl(text);
    copyResult(B, text, ok, child || '児童B', '見本の案内文（リンクつき）です。本番ではご家庭ごとの専用リンクになります。ほかの家庭には送らないでください。');
    return;
  }
  if (B) B.disabled = true;
  try { const tok = await sb('rpc/leo_make_token_link', { method: 'POST', body: JSON.stringify({ p_kind: kind, p_child: child, p_term: term, p_plan: planId || null, p_doc: doc }) });
    const url = planHogoUrl(kind, tok);
    const text = planLineMsg(kind, url, doc);
    const ok = await copyUrl(text);
    await planLogSend(kind, child, term, planId, doc, tok, null);
    copyResult(B, text, ok, child, '案内の文（リンクつき）をコピーしました。ほかの家庭には送らないでください。' + (kind === 'doui' ? 'リンクは30日で期限が切れ、同意が1回入ると使えなくなります。あとで本文を直したときは、リンクをもう一度作ってください。' : '')); }
  catch (e) { copyError(B, e.message, child); }
  finally { if (B) B.disabled = false; }
}
async function planLogSend(kind, child, term, planId, doc, tok, url, via) {
  try { if (!child && planId) { const p = await planGet(planId); child = p.child; term = `第${p.term_no}期`; }
    await sb('leo_link_sends', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ kind, child, term, plan_id: planId || null, doc: doc || null, token: tok, url, via: via || 'ポータル' }) }); } catch (e) { }
}
// 再送：前と同じリンクをコピーし、送った記録を足す（ポータルからは送らない）
async function planResend(kind, child, term, planId, doc) {
  const B = copyBtnEl();
  if (DEMO) {
    const text = planLineMsg(kind, planDemoUrl(kind, doc), doc);
    const ok = await copyUrl(text);
    copyResult(B, text, ok, child, '見本の案内文（リンクつき）です。送った記録は見本では残しません。');
    return;
  }
  try {
  const D0 = await planData(), N = s => String(s || '').replace(/\s/g, '');
  const prev = (D0.sends || []).filter(x => x.kind === kind && N(x.child) === N(child) && (kind === 'mon' ? x.term === term : x.plan_id === planId && x.doc === doc)).pop();
  let tok = kind === 'mon' ? (D0.links.find(l => N(l.child) === N(child) && l.term === term) || {}).token : (D0.clinks.filter(l => l.plan_id === planId && l.doc === doc && !l.used_at && new Date(l.expires_at) > new Date()).pop() || {}).token;
  let url = tok ? planHogoUrl(kind, tok) : prev && prev.url;
  if (!url) { await planLink(kind, kind === 'mon' ? child : '', kind === 'mon' ? term : '', planId, doc); return; }
  const text = planLineMsg(kind, url, doc);
  const ok = await copyUrl(text);
  await planLogSend(kind, child, term, planId, doc, tok || null, tok ? null : url, tok ? 'ポータル（再送）' : 'Google（再送）');
  copyResult(B, text, ok, child, (tok ? '' : 'これはGoogleフォームのリンクです（全員共通）。') + '案内の文（リンクつき）をコピーしました。送った記録を1件足しました。');
  } catch (e) { copyError(B, e.message, child); }
}
// ④ 職員モニタリング：カードの期の活動記録（日誌Q列＋ポータルの下書き由来）を日付順にまとめる。ボットが文章に整える
// カードの期（次期）が始まっていれば次期開始日から今日。まだなら今の計画期間。月の1日には丸めない。
// opt.view があると、作り終えたあとでその画面を開き直す（モニタリングシート）。opt.onNote は結果の表示先。
function staffMonPeriod(r, todayIso) {
  const tk = (r && r._track) || {};
  const today = String(todayIso || '').slice(0, 10);
  const nextStart = tk.next_start ? String(tk.next_start).slice(0, 10) : '';
  const periodFrom = tk.period_from ? String(tk.period_from).slice(0, 10) : '';
  const periodTo = tk.period_to ? String(tk.period_to).slice(0, 10) : '';
  let from = null, to = today || null;
  if (nextStart && today && nextStart <= today) from = nextStart;
  else if (periodFrom) {
    from = periodFrom;
    if (periodTo && today && periodTo < today) to = periodTo;
  } else {
    const m = String((r && r['現在の計画期間']) || '').match(/(\d{4})年\s*(\d{1,2})月/);
    if (m) from = `${m[1]}-${String(m[2]).padStart(2, '0')}-01`;
    else if (nextStart) from = addDays(nextStart, -183);
    else if (today) from = addDays(today, -183);
  }
  return { from, to };
}
async function staffMon(name, term, cur, opt) {
  opt = opt || {};
  const B = copyBtnEl(), NN = x => String(x || '').replace(/[\s\u3000]/g, '');
  const say = h => { if (typeof opt.onNote === 'function') opt.onNote(h); else copyNote(B, h, name); };
  const bad = h => say(`<p style="background:#fde8e8;color:#b00;padding:10px;border-radius:6px;font-weight:bold;margin:6px 0">${h}</p>`);
  if (DEMO) { say('<p class="note">見本モードなので作りません。</p>'); return; }
  if (B) B.disabled = true;
  try {
    say('<p class="note">作っています…</p>');
    const r = (await trackRows()).find(x => NN(x['児童名']) === NN(name)) || {};
    const { from, to } = staffMonPeriod(r, today());
    if (!from || !to) { bad('期間が分かりません。管理表の次期開始日を入れてください'); return; }
    const full = (await sb(`leo_nikki_full?day=gte.${from}&day=lte.${to}&order=day&select=day,child,activity_text`)).filter(x => NN(x.child) === NN(name) && x.activity_text && String(x.activity_text).trim());
    // 日誌（DB）に行がない過去の日は、活動記録（leo_activity）から直接補う
    const have = new Set(full.map(x => x.day));
    const extra = (await sb(`leo_activity?day=gte.${from}&day=lte.${to}&order=day&select=day,child,text`)).filter(x => NN(x.child) === NN(name) && x.text && String(x.text).trim() && !have.has(x.day)).map(x => ({ day: x.day, child: x.child, activity_text: x.text }));
    const rows = full.concat(extra).sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0);
    if (!rows.length) { bad(`この期間（${from}〜${to}）の活動記録がありません。日誌に活動記録が入っていません`); return; }
    const text = `【${from}〜${to} の活動記録から（${rows.length}日分）】\n` + rows.map(x => `${fmtDay(x.day)}　${x.activity_text}`).join('\n');
    await sb('leo_staff_mon?on_conflict=child,term', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ child: name, term, period_from: from, period_to: to, text: text.slice(0, 20000), source: '自動（簡易）' }) });
    say(`<p style="background:#e6f6e6;color:#1a6b1a;padding:10px;border-radius:6px;font-weight:bold;margin:6px 0">作りました（${rows.length}日分）</p>`);
    if (opt.view) MON_FLASH = `活動記録から作り直しました（${rows.length}日分）。`;
    setTimeout(() => renderLeoView(opt.view || 'plan'), opt.view ? 400 : 1500);
  } catch (e) { bad('失敗しました：' + esc(e.message)); }
  finally { if (B) B.disabled = false; }
}
// ===== モニタリングシート（#leo/monitoring）：相談員に渡す用紙。最新の期を手入力し、印刷する =====
let MON_LOADED = '';
let MON_FLASH = '';
function monChildFromHash() {
  const hash = String((typeof location !== 'undefined' && location.hash) || '');
  const i = hash.indexOf('?');
  if (i < 0) return '';
  return (new URLSearchParams(hash.slice(i + 1)).get('child') || '').trim();
}
function monLatestRow(staff, name) {
  const want = planNormName(name);
  const hit = (staff || []).filter(x => x && planNormName(x.child) === want);
  hit.sort((a, b) => (planTermNo(b.term) || 0) - (planTermNo(a.term) || 0) || String(b.made_at || '').localeCompare(String(a.made_at || '')));
  return hit[0] || null;
}
function monBlankTerm(rows, name) {
  const r = (rows || []).find(x => x && planNormName(x['児童名']) === planNormName(name));
  if (!r) return { term: '第1期', from: '', to: '', term_no: 1 };
  const cur = parseInt(String(r['現在の期'] || '').replace(/\D/g, ''), 10) || 0;
  const tk = r._track || {};
  let from = tk.period_from ? String(tk.period_from).slice(0, 10) : '';
  const to = tk.period_to ? String(tk.period_to).slice(0, 10) : '';
  if (!from) {
    const m = String(r['現在の計画期間'] || '').match(/(\d{4})年\s*(\d{1,2})月/);
    if (m) from = `${m[1]}-${String(m[2]).padStart(2, '0')}-01`;
  }
  return { term: `第${cur}期`, from, to, term_no: cur };
}
function monOffice() {
  let list = [];
  try { list = (typeof C !== 'undefined' && C && C.offices) || (typeof PORTAL_CONFIG !== 'undefined' && PORTAL_CONFIG && PORTAL_CONFIG.offices) || []; } catch (e) { list = []; }
  const o = (list || []).find(x => x && x.id === 'leo') || {};
  return { name: o.name || 'レオ', no: String(o.officeNo || o.office_no || o.no || '2450201047') };
}
function monDateLabel(iso) {
  const m = String(iso || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const y = +m[1], mo = +m[2], d = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return '';
  return y >= 2019 ? `令和${y - 2018}年${mo}月${d}日` : `${y}年${mo}月${d}日`;
}
function monPeriodLabel(term, from, to) {
  const a = monDateLabel(from), b = monDateLabel(to);
  const span = a && b ? `${a} 〜 ${b}` : (a || b);
  return [term, span].filter(Boolean).join('　');
}
function monGoalsFromHonan(text) {
  const plain = String(text || '').replace(/^#[TR] /gm, '').replace(/\r/g, '');
  const section = (re) => {
    const m = plain.match(re);
    if (!m) return '';
    const rest = plain.slice(m.index + m[0].length);
    const cut = rest.search(/\n【/);
    return (cut < 0 ? rest : rest.slice(0, cut)).trim();
  };
  const long_term = section(/【\s*長期目標\s*】/).split('\n').map(l => l.trim()).filter(l => l && !/^目標[：:]\s*$/.test(l)).join('\n').replace(/^目標[：:]\s*/, '').trim();
  const shortRaw = section(/【\s*短期目標[^】]*】/);
  const chunks = shortRaw ? shortRaw.split(/\n(?=\d+\s*[.．、]\s*\S)/) : [];
  const short_term = [];
  for (const chunk of chunks) {
    const gm = chunk.match(/目標[：:][ \t]*(\S[^\n]*)/);
    if (gm && gm[1].trim()) short_term.push(gm[1].trim());
  }
  if (!short_term.length && shortRaw) {
    shortRaw.split('\n').map(l => l.trim()).filter(Boolean).forEach(l => {
      if (/^支援[：:]/.test(l) || /^目標[：:]\s*$/.test(l) || /^【/.test(l)) return;
      if (/^(?:\d+\s*[.．、]\s*)?(?:健康・生活|運動・感覚|認知・行動|言語・コミュニケーション|人間関係・社会性)/.test(l)) return;
      if (l.length < 6) return;
      short_term.push(l.replace(/^目標[：:]\s*/, ''));
    });
  }
  // 古いGoogleドキュメントから取り込んだ計画書は【長期目標】の見出しがなく、「長期目標：〜」や【個別支援目標と内容】の書き方になっている。
  // 今までの読み方で取れなかったときだけ、その書き方から読む（取れていた計画書の結果は変えない）。
  let lt = long_term, st = short_term;
  if (!lt) {
    const m = plain.match(/^[ \t]*[-・]?[ \t]*長期目標[ \t]*[：:][ \t]*(\S[^\n]*)$/m);
    if (m) lt = m[1].trim();
  }
  if (!st.length) {
    const kobetsu = section(/【\s*個別支援目標[^】]*】/);
    if (kobetsu) {
      kobetsu.split('\n').map(l => l.trim()).forEach(l => {
        const gm = l.match(/^目標[：:][ \t]*(\S.*)$/);
        if (gm) st.push(gm[1].trim());
      });
    }
  }
  return { long_term: lt, short_term: st };
}
function monGoalList(parsed) {
  const out = [];
  if (parsed && parsed.long_term) out.push(parsed.long_term);
  (parsed && parsed.short_term || []).forEach(g => { if (g) out.push(g); });
  return out;
}
function monUpdateLabel(iso) {
  const m = String(iso || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const fw = s => String(Number(s)).replace(/[0-9]/g, d => String.fromCharCode(d.charCodeAt(0) + 0xFEE0));
  return `${fw(m[2])}月${fw(m[3])}日更新`;
}
function monNormCell(r) {
  r = r || {};
  return { goal: String(r.goal || ''), trend: String(r.trend || ''), rating: r.rating == null ? '' : String(r.rating), issues: String(r.issues || '') };
}
function monRowHtml(r) {
  r = monNormCell(r);
  const rate = [1, 2, 3, 4, 5].map(n => `<option value="${n}"${r.rating === String(n) ? ' selected' : ''}>${n}</option>`).join('');
  return `<tr>
    <td><textarea class="mon-goal" rows="4" onblur="monSave()">${esc(r.goal)}</textarea></td>
    <td><textarea class="mon-trend" rows="6" onblur="monSave()">${esc(r.trend)}</textarea></td>
    <td><select class="mon-rating" onblur="monSave()"><option value=""></option>${rate}</select></td>
    <td><textarea class="mon-issues" rows="5" onblur="monSave()">${esc(r.issues)}</textarea><button type="button" onclick="monDelRow(this)">この行を消す</button></td>
  </tr>`;
}
function monReadRows() {
  let trs = [];
  try { trs = [...document.querySelectorAll('#mon_tbl tbody tr')]; } catch (e) { trs = []; }
  return trs.map(tr => monNormCell({
    goal: (tr.querySelector('.mon-goal') || {}).value,
    trend: (tr.querySelector('.mon-trend') || {}).value,
    rating: (tr.querySelector('.mon-rating') || {}).value,
    issues: (tr.querySelector('.mon-issues') || {}).value,
  }));
}
function monPrintHtml(v) {
  const off = monOffice();
  const rows = (v.rows || []).map(monNormCell);
  const head = `<tr><th>目標</th><th>期間中の主な行動の推移</th><th>総合評価</th><th>進捗と現在の課題</th></tr>`;
  const body = rows.map(r => `<tr><td>${esc(r.goal)}</td><td>${esc(r.trend)}</td><td class="rate">${esc(r.rating)}</td><td>${esc(r.issues)}</td></tr>`).join('');
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>モニタリング ${esc(v.child || '')}</title>
<style>
@page { size: A4 landscape; margin: 0; }
html, body { margin: 0; }
body { font-family: "Hiragino Mincho ProN", "Yu Mincho", "Hiragino Sans", "Noto Sans JP", serif; font-size: 9pt; line-height: 1.45; color: #111; }
#mon_page { width: 297mm; padding: 14mm 15mm 12mm 16mm; box-sizing: border-box; transform-origin: top left; }
h1 { text-align: center; font-size: 14pt; letter-spacing: 0.45em; margin: 0 0 3mm; }
.meta { display: flex; flex-wrap: wrap; gap: 0 8mm; }
.meta p { margin: 0.3mm 0; }
table { width: 100%; border-collapse: collapse; margin-top: 2mm; }
th, td { border: 1px solid #222; padding: 1.5mm 1.8mm; vertical-align: top; text-align: left; }
th { background: #f6f1e6; font-size: 9pt; }
th:first-child { width: 22%; } th:nth-child(2) { width: 38%; } tr { break-inside: avoid; }
td { white-space: pre-wrap; }
.rate { text-align: center; width: 18mm; }
.foot { margin-top: 4mm; display: flex; gap: 12mm; align-items: flex-end; }
.foot p { margin: 0; }
.ul { display: inline-block; width: 60mm; border-bottom: 1px solid #111; margin-left: 6mm; height: 1.1em; vertical-align: bottom; }
</style></head><body>
<div id="mon_page">
<h1>モニタリング</h1>
<div class="meta">
<p>事業所名：${esc(off.name)}</p>
<p>事業所番号：${esc(off.no)}</p>
<p>児童名：${esc(v.child || '')}</p>
<p>更新日：${esc(v.update_label || '')}</p>
</div>
<table>${head}${body}</table>
<div class="foot">
<p>相談支援専門員　御中</p>
<p>作成者（児発管）<span class="ul"></span></p>
</div>
</div>
<script>setTimeout(function(){var p=document.getElementById('mon_page');var H=204*96/25.4;var h=p.scrollHeight;if(h>H){var k=H/h;p.style.transform='scale('+k+')';document.documentElement.style.height=document.body.style.height=(h*k)+'px';document.documentElement.style.overflow=document.body.style.overflow='hidden';}print()},300)<\/script>
</body></html>`;
}
function monDiaryLines(rows, child) {
  const want = planNormName(child);
  const out = [];
  for (const r of rows || []) {
    if (!r || planNormName(r.child) !== want) continue;
    const text = String(r.text || r.activity_text || '').trim();
    if (!text) continue;
    out.push({ day: String(r.day || '').slice(0, 10), child, text: text.slice(0, 800) });
    if (out.length >= 200) break;
  }
  return out;
}
async function monLoadDiary(child, from, to) {
  if (!from || !to) return [];
  if (DEMO) {
    return monDiaryLines(DEMO_DATA.nikki.map(r => ({ day: '2026-05-08', child: r.child, text: r.activity || '' })), child);
  }
  const [full, act] = await Promise.all([
    sb(`leo_nikki_full?day=gte.${from}&day=lte.${to}&select=day,child,activity_text`).catch(() => []),
    sb(`leo_activity?day=gte.${from}&day=lte.${to}&select=day,child,text`).catch(() => []),
  ]);
  const have = new Set(monDiaryLines(full, child).map(x => x.day));
  const extra = (act || []).filter(x => !have.has(String(x.day || '').slice(0, 10)));
  return monDiaryLines([].concat(full || [], extra), child);
}
function monHonanOf(plans, name, termNo) {
  const want = planNormName(name);
  const hit = (plans || []).filter(p => p && planNormName(p.child) === want && Number(p.term_no) === Number(termNo) && String(p.honan || '').trim());
  return hit.length ? hit[0].honan : '';
}

async function monRoster(rows) {
  const LEFT = await loadLeftIndex();
  const tday = today();
  let raw = [];
  if (DEMO) {
    raw = [...PLAN_DEMO_ROWS.map(r => r['児童名']), ...DEMO_DATA.nikki.map(r => r.child), ...DEMO_DATA.kata.map(r => r['児童名']), ...DEMO_BILL.kids.map(k => k.name)];
  } else {
    const [info, kata, kei] = await Promise.all([
      sb('leo_child_info?select=name&order=name').catch(() => []),
      sheetRows('kata').catch(() => []),
      Promise.resolve(rows || []),
    ]);
    raw = [...(info || []).map(x => x.name), ...(kata || []).map(r => r['児童名']), ...(kei || []).map(r => r['児童名'])];
  }
  const seen = new Set();
  const all = [];
  for (const n of raw) {
    if (!n || String(n).startsWith('※')) continue;
    const k = planNormName(n);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    all.push(String(n));
  }
  all.sort((a, b) => a.localeCompare(b, 'ja'));
  const names = all.filter(n => !leftDone(LEFT, n, tday));
  const want = monChildFromHash();
  let sel = '';
  if (want) {
    sel = names.find(n => planNormName(n) === planNormName(want)) || '';
    if (!sel) {
      const left = all.find(n => planNormName(n) === planNormName(want));
      if (left) { names.push(left); sel = left; }
    }
  }
  return { names, sel, LEFT, tday };
}
function monSnapNow() {
  const child = ($('mon_child') || {}).value || '';
  const term = (($('mon_term') || {}).value || '').trim();
  const from = ($('mon_from') || {}).value || '';
  const to = ($('mon_to') || {}).value || '';
  const update_label = (($('mon_label') || {}).value || '').trim();
  return { child, term, from, to, update_label, rows: monReadRows() };
}
LEO_VIEWS.monitoring = async function () {
  if (!DEMO && !canManage()) return `<h3>モニタリングシート（相談員へ渡す印刷）</h3><p class="note">この画面は児発管・管理者・事務が使います。</p><p><a href="#leo/plan">個別支援計画（管理）</a></p>`;
  const pack = DEMO
    ? { rows: PLAN_DEMO_ROWS, mons: [], plans: PLAN_DEMO_DB.plans }
    : { rows: await trackRows().catch(() => []), mons: await sb('leo_monitoring?select=id,child,term,period_from,period_to,update_label,rows,source,updated_at').catch(() => []), plans: await sb('leo_plans?select=child,term_no,honan,start_on,end_on').catch(() => []) };
  const roster = await monRoster(pack.rows);
  const sel = roster.sel;
  const saved = sel ? monLatestRow((pack.mons || []).map(x => ({ ...x, made_at: x.updated_at })), sel) : null;
  const blank = sel ? monBlankTerm(pack.rows, sel) : { term: '', from: '', to: '', term_no: 1 };
  const term = saved ? (saved.term || '') : blank.term;
  const termNo = planTermNo(term) || blank.term_no || 1;
  const from = saved && saved.period_from ? String(saved.period_from).slice(0, 10) : blank.from;
  const to = saved && saved.period_to ? String(saved.period_to).slice(0, 10) : blank.to;
  const honan = sel ? monHonanOf(pack.plans, sel, termNo) : '';
  const planGoals = monGoalList(monGoalsFromHonan(honan));
  window.MON_PLAN_ROWS = planGoals;
  const stored = saved && Array.isArray(saved.rows) && saved.rows.length ? saved.rows.map(monNormCell) : planGoals.map(g => monNormCell({ goal: g }));
  const rows = stored.length ? stored : [monNormCell({})];
  const label = saved && saved.update_label ? saved.update_label : (sel ? monUpdateLabel(today()) : '');
  const id = saved && saved.id != null ? String(saved.id) : '';
  MON_LOADED = sel ? JSON.stringify({ child: sel, term, from, to, update_label: label, rows: rows.map(monNormCell) }) : '';
  const opt = n => `<option value="${esc(n)}"${n === sel ? ' selected' : ''}>${esc(n)}${leftDone(roster.LEFT, n, roster.tday) ? '（退所）' : ''}</option>`;
  const css = `<style>.mon-tbl{width:100%;border-collapse:collapse;margin:8px 0}.mon-tbl th,.mon-tbl td{border:1px solid #ccd;padding:6px;vertical-align:top}.mon-tbl th{background:#f6f1e6;font-size:14px}.mon-tbl textarea,.mon-tbl select{width:100%;box-sizing:border-box;font-size:15px}.mon-tbl .mon-rating{width:5em}</style>`;
  const form = !sel ? '' : `
    <p class="note">${saved ? `保存してある表です。出典：${esc(saved.source || '')}。` : (planGoals.length ? '個別支援計画（本案）の目標を入れました。評価はまだ空です。' : '計画書から目標を取り出せませんでした。行を足して、目標を手で入れてください。')}</p>
    <p class="note" id="mon_draftnote">評価は下書きです。確認して直してから印刷してください。</p>
    <input type="hidden" id="mon_id" value="${esc(id)}">
    <label style="display:block;margin:8px 0">期<br><input id="mon_term" value="${esc(term)}" onblur="monSave()" style="font-size:18px;padding:8px;width:12em"></label>
    <div style="display:flex;flex-wrap:wrap;gap:12px;margin:8px 0">
      <label>期間のはじめ<br><input type="date" id="mon_from" value="${esc(from)}" onblur="monSave()" style="font-size:16px;padding:8px"></label>
      <label>期間のおわり<br><input type="date" id="mon_to" value="${esc(to)}" onblur="monSave()" style="font-size:16px;padding:8px"></label>
      <label>更新日<br><input id="mon_label" value="${esc(label)}" onblur="monSave()" style="font-size:16px;padding:8px;width:12em"></label>
    </div>
    <div style="overflow-x:auto"><table class="mon-tbl" id="mon_tbl"><thead><tr><th>目標</th><th>期間中の主な行動の推移</th><th>総合評価</th><th>進捗と現在の課題</th></tr></thead><tbody>${rows.map(monRowHtml).join('')}</tbody></table></div>
    <p style="display:flex;flex-wrap:wrap;gap:8px">
      <button type="button" onclick="monAddRow()">行を足す</button>
      <button type="button" onclick="monApplyPlanGoals()">計画書から目標を読み込む</button>
      <button type="button" onclick="monSave(true)" style="font-size:16px;padding:10px 16px">保存</button>
      <button type="button" onclick="monEval()" style="font-size:16px;padding:10px 16px">AIで評価を作る</button>
      <button type="button" onclick="monPrint()" style="font-size:16px;padding:10px 16px">印刷する</button>
    </p>
    <p class="note">欄を離れたときと「保存」で保存します。AIで評価を作るときは、いまの推移・評価・課題がある場合、上書きしてよいか確認します。印刷はA4横です。</p>`;
  return `<h3>モニタリングシート（相談員へ渡す印刷）</h3>${demoNote()}${css}
    <label style="display:block;margin:8px 0">児童<br>
      <select id="mon_child" onchange="monOpen(this.value)" style="font-size:18px;padding:8px;width:100%;max-width:28em">
        <option value="">選んでください</option>
        ${roster.names.map(opt).join('')}
      </select>
    </label>
    ${form}
    <div id="mon_msg"></div>`;
};
function monOpen(name) {
  const q = name ? '?child=' + encodeURIComponent(name) : '';
  location.hash = 'leo/monitoring' + q;
}
function monFillRows(rows) {
  const tb = document.querySelector('#mon_tbl tbody');
  if (!tb) return;
  tb.innerHTML = (rows.length ? rows : [{}]).map(monRowHtml).join('');
}
function monAddRow() {
  const tb = document.querySelector('#mon_tbl tbody');
  if (!tb) return;
  tb.insertAdjacentHTML('beforeend', monRowHtml({}));
}
function monDelRow(btn) {
  const tr = btn && btn.closest ? btn.closest('tr') : null;
  if (!tr) return;
  if (!confirm('この行を消します。よろしいですか？')) return;
  tr.remove();
  monSave(true);
}
function monApplyPlanGoals() {
  const src = window.MON_PLAN_ROWS || [];
  const msg = $('mon_msg');
  if (!src.length) { if (msg) msg.textContent = '計画書から目標を取り出せませんでした。行を足して手で入れてください。'; return; }
  const cur = monReadRows();
  if (cur.some(r => r.goal || r.trend || r.issues) && !confirm('計画書の目標を表に入れます。いまの目標文は置き換わります。よろしいですか？')) return;
  monFillRows(src.map(g => ({ goal: g })));
}
async function monSave(force) {
  const msg = $('mon_msg');
  const got = monSnapNow();
  if (!got.child) { if (force && msg) msg.textContent = '児童を選んでください。'; return; }
  if (!got.term) { if (msg) msg.textContent = '期を入れてください。'; return; }
  if (!got.rows.length) { if (force && msg) msg.textContent = '行がありません。'; return; }
  const snap = JSON.stringify({ child: got.child, term: got.term, from: got.from, to: got.to, update_label: got.update_label, rows: got.rows.map(monNormCell) });
  if (!force && snap === MON_LOADED) return;
  if (DEMO) { MON_LOADED = snap; if (msg) msg.textContent = '見本モードなので保存しません。'; return; }
  const rows = got.rows.map(r => ({ goal: r.goal.trim(), trend: r.trend.trim(), rating: /^[1-5]$/.test(r.rating) ? Number(r.rating) : null, issues: r.issues.trim() }));
  const body = { child: got.child, term: got.term, period_from: got.from || null, period_to: got.to || null, update_label: got.update_label.slice(0, 40), rows, source: window.MON_SOURCE || '手入力', updated_at: new Date().toISOString() };
  const uid = typeof leoMyUid === 'function' ? leoMyUid() : '';
  if (uid) body.updated_by = uid;
  const id = (($('mon_id') || {}).value || '').trim();
  try {
    if (id) {
      await sb(`leo_monitoring?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(body) });
    } else {
      const made = await sb('leo_monitoring?on_conflict=child,term', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify(body) });
      const nid = made && made[0] && made[0].id;
      if (nid != null && $('mon_id')) $('mon_id').value = String(nid);
    }
    MON_LOADED = snap;
    if (msg && force) msg.textContent = '保存しました。';
  } catch (e) { if (msg) msg.textContent = e.message; }
}
// モニタリングシート：AIの評価文に人名が残っていたら「〇〇」にかえる（2026-12-15）。
// 見つけ方はサーバの検査（monitoring-eval/rules.js）と同じ：〇〇くん・〇〇ちゃん・先生、ほかの児童の名前。
// 本人（そのシートの児童）の名前はかえない。「ちゃんと」「赤ちゃん」など人名でない言葉はかえない。
function monNameParts(n) {
  const raw = String(n || '').trim();
  const parts = raw.split(/[\s\u3000]+/).filter(Boolean);
  const out = new Set([planNormName(raw)]);
  // 名簿は「姓 名」。本文では名だけ（例：たろうくん）で出ることも多いので名も見る（1文字の名はふつうの言葉と重なるので見ない）
  if (parts.length >= 2 && parts[parts.length - 1].length >= 2) out.add(parts[parts.length - 1]);
  return [...out].filter(x => x.length >= 2);
}
function monMaskNames(text, child, otherNames) {
  let t = String(text || '');
  let count = 0;
  const selfNorm = planNormName(child);
  const selfParts = new Set(monNameParts(child));
  if (selfNorm) selfParts.add(selfNorm);
  const isSelf = s => { const k = planNormName(s); return !!k && [...selfParts].some(p => p === k || (k.length >= 2 && p.endsWith(k))); };
  const escRe = c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // 1. ほかの児童の名前（名簿から）。長いものから先にかえる。空白入り（姓 名）の書き方にも当てる
  const others = [];
  for (const n of otherNames || []) {
    if (!planNormName(n) || planNormName(n) === selfNorm) continue;
    for (const p of monNameParts(n)) if (!isSelf(p)) others.push(p);
  }
  for (const p of [...new Set(others)].sort((a, b) => b.length - a.length)) {
    const re = new RegExp(p.split('').map(escRe).join('[\\s\\u3000]?'), 'g');
    t = t.replace(re, () => { count++; return '〇〇'; });
  }
  const notName = /^(?:お|皆|みん|みな|たく|坊|ぼっ|赤|あか|おじ|おば|兄|姉|弟|妹|隣|となり|こっち|そっち|あっち|どっち)$/;
  // 2. 〇〇くん・〇〇ちゃん（「ちゃんと」「赤ちゃん」などは人名ではないので除く）
  t = t.replace(/([^\s、。「」（）()]{1,16}?)(くん|ちゃん)(?!と|氏)/g, (m, pre, suf) => {
    if (suf === 'ちゃん' && /[赤あ]$/.test(pre)) return m;
    if (/〇〇$/.test(pre)) return m;
    let i = pre.length;
    while (i > 0 && !/[はがをにへとでもやのねよ、。！!？?「」（）()\s\u3000]/.test(pre[i - 1])) i--;
    const name = pre.slice(i);
    if (!name || notName.test(name) || isSelf(name)) return m;
    count++;
    return pre.slice(0, i) + '〇〇' + suf;
  });
  // 3. 〇〇先生は「〇〇」に、先生だけなら「職員」に（本人あての呼び方はそのまま）
  t = t.replace(/([^\s、。「」（）()]{0,16}?)先生/g, (m, pre) => {
    let i = pre.length;
    while (i > 0 && !/[はがをにへとでもやのねよ、。！!？?「」（）()\s\u3000]/.test(pre[i - 1])) i--;
    const name = pre.slice(i);
    if (name && isSelf(name)) return m;
    count++;
    return pre.slice(0, i) + (name ? '〇〇先生' : '職員');
  });
  t = t.replace(/〇〇(?:[\s\u3000]*〇〇)+/g, '〇〇');
  return { text: t, count };
}
async function monEval() {
  const msg = $('mon_msg');
  const got = monSnapNow();
  if (!got.child) { if (msg) msg.textContent = '児童を選んでください。'; return; }
  let goals = got.rows.map(r => r.goal.trim()).filter(Boolean);
  // 目標の欄が全部空なら、計画書から読んだ目標（画面を開いたときに読んだもの）を表に入れてから評価する。
  const planSrc = (window.MON_PLAN_ROWS || []).map(g => String(g || '').trim()).filter(Boolean);
  if (!goals.length && planSrc.length) {
    monFillRows(planSrc.map(g => ({ goal: g })));
    got.rows = monReadRows();
    goals = got.rows.map(r => r.goal.trim()).filter(Boolean);
  }
  if (!goals.length) { if (msg) msg.textContent = planSrc.length ? '目標を入れてから押してください。' : '目標の欄が空で、計画書からも目標を取り出せませんでした。目標を入れてから押してください。'; return; }
  if (got.rows.some(r => r.trend || r.issues || r.rating) && !confirm('AIの評価で、いまの推移・評価・課題を上書きします。よろしいですか？')) return;
  if (DEMO) {
    monFillRows(got.rows.map(r => r.goal.trim() ? { goal: r.goal, trend: '公園で鬼ごっこをして、友だちに順番をゆずる姿がありました（5月）。', rating: '3', issues: 'できたことを一緒に喜びながら、これからも活動の中で様子を見守っていきます。' } : r));
    if (msg) msg.textContent = '見本モードなのでAIは呼びません。表の形だけ見本で入れています。';
    return;
  }
  if (msg) msg.textContent = '評価を作っています…';
  try {
    const diary = await monLoadDiary(got.child, got.from, got.to);
    if (!diary.length) { if (msg) msg.textContent = 'この期間の活動記録がありません。'; return; }
    const names = [...document.querySelectorAll('#mon_child option')].map(o => o.value).filter(Boolean);
    const s = JSON.parse(localStorage.getItem('sess') || '{}');
    const r = await fetch(C.supabaseUrl + '/functions/v1/monitoring-eval', { method: 'POST', headers: { apikey: C.supabaseKey, Authorization: 'Bearer ' + (s.token || ''), 'Content-Type': 'application/json' },
      body: JSON.stringify({ child: got.child, update_label: got.update_label, goals, diary, other_names: names.filter(n => planNormName(n) !== planNormName(got.child)), staff_names: [] }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { if (msg) msg.textContent = j.error || '評価を作れませんでした。'; return; }
    const made = j.rows || [];
    // 人名が残っていたら自動で〇〇にかえる（目標文は計画書の原文なのでそのまま）
    const monNames = [...document.querySelectorAll('#mon_child option')].map(o => o.value).filter(Boolean);
    let masked = 0;
    monFillRows(got.rows.map((row, i) => {
      const hit = made[i] || {};
      const tr = monMaskNames(hit.trend || '', got.child, monNames);
      const is = monMaskNames(hit.issues || '', got.child, monNames);
      masked += tr.count + is.count;
      return { goal: row.goal, trend: tr.text, rating: hit.rating == null ? '' : String(hit.rating), issues: is.text };
    }));
    if (j.update_label && $('mon_label') && !got.update_label) $('mon_label').value = j.update_label;
    window.MON_SOURCE = 'AI';
    await monSave(true);
    window.MON_SOURCE = '手入力';
    let warn = String(j.warning || '');
    if (warn && masked) {
      // 人名の注意は、もう〇〇にかえたので出さない。ほかの注意だけ残す
      const head = warn.split('\n')[0];
      const rest = warn.split('\n').slice(1).filter(l => l && !/人名|他の児童の名前|職員名/.test(l));
      warn = rest.length ? [head, ...rest].join('\n') : '';
    }
    const note = masked ? '人名を〇〇にかえました。' : '';
    if (msg) msg.textContent = [note, warn || (note ? '確認して直してから印刷してください。' : '')].filter(Boolean).join('\n') || '評価を入れました。確認して直してから印刷してください。';
  } catch (e) { if (msg) msg.textContent = e.message; }
}
function monPrint() {
  const got = monSnapNow();
  const msg = $('mon_msg');
  if (!got.child) { if (msg) msg.textContent = '児童を選んでください。'; return; }
  const html = monPrintHtml({ child: got.child, update_label: got.update_label, rows: got.rows });
  const w = window.open('', '_blank');
  if (!w) { alert('ポップアップを許可してください'); return; }
  w.document.write(html);
  w.document.close();
}

// ===== 型表・送迎の配慮はレオの職員が直す。入力画面（#leo/master）は児発管・管理者・事務 =====
// 2026-12-14：送迎の配慮（児童ごと）は型表の右端の列にした。タブは型表だけ。
const MASTER_LABEL = { kata: '送迎 型表' };
const STAFF_MASTER_LABEL = { kata: '送迎 型表' };
const KATA_CARE_COL = '送迎の配慮';
// 児童名の照らし合わせ：空白（全角・半角）を除いて比べる
const kataCareKey = n => String(n || '').replace(/[\s\u3000]/g, '');
let MASTER_KIND = 'kata';
// 型表の画面上の列順だけ。data-c は保存されている列名のまま（迎え時間＝迎え開始、送り時間＝送り終了、送り場所＝送り場所（空欄なら自宅））。ここに無い列は今の順でうしろ。
const KATA_COL_SLOTS = [
  ['曜日'], ['児童名'], ['利用週'], ['利用開始'], ['利用終了'], ['迎え順'],
  ['迎え開始', '迎え時間'], ['迎え場所'], ['学校お迎え時刻（基準）※空欄なら迎え開始'], ['迎え担当'], ['送り順'],
  ['送り終了', '送り時間'], ['送り場所（空欄なら自宅）', '送り場所'], ['送り担当'],
];
function orderKataCols(cols) {
  const left = [...cols];
  const out = [];
  for (const names of KATA_COL_SLOTS) {
    let picked = -1;
    for (const n of names) { const i = left.indexOf(n); if (i >= 0) { picked = i; break; } }
    if (picked >= 0) out.push(left.splice(picked, 1)[0]);
  }
  return out.concat(left);
}
// 型表の見出しだけ。保存する列名（data-c）は変えない。
const KATA_DRIVER_COLS = { '迎え担当': 1, '送り担当': 1 };
function kataColLabel(c) {
  if (c === '迎え開始') return '迎え時間';
  if (c === '送り終了') return '送り時間';
  if (c === '学校お迎え時刻（基準）※空欄なら迎え開始') return '学校お迎え時刻';
  return c;
}
LEO_VIEWS.master = async function () {
  return renderMasterEditor('master');
};
function masterLabels(view) {
  return view === 'kata' ? STAFF_MASTER_LABEL : MASTER_LABEL;
}
function masterSheetNote(kind, saved) {
  if (kind === 'kata') {
    return saved
      ? 'ポータルに保存した型表が正です。行を足して直し、「保存」できます。保存すると、利用者情報と紐づけ、今日以降の予定に反映します。その日だけの変更は日誌・カレンダーです。Googleの表へは書き戻しません。'
      : 'まだポータルに保存していません。下は古いGoogleの写しです。直して「保存」すると、ポータルの型表が正になり、今日以降の予定に反映します（Googleの表は変わりません）。';
  }
  return (saved
    ? 'ポータルで入力した内容です（ポータルの画面はこちらを使います）。'
    : 'まだポータルで入力していません。下はGoogleの表の写しです。「保存」するとポータルの表になります（Googleの表は変わりません）。');
}
async function renderMasterEditor(view) {
  if (view !== 'kata' && !canManage()) return '<p>この画面は児発管・管理者・事務だけです。</p>';
  const labels = masterLabels(view);
  if (!labels[MASTER_KIND]) MASTER_KIND = 'kata';
  // タブが1つだけならタブのボタンは出さない
  const tabs = Object.keys(labels).length > 1 ? '<p class="ptabs">' + Object.entries(labels).map(([k, l]) => `<button class="${k === MASTER_KIND ? 'on' : ''}" onclick="MASTER_KIND='${k}';renderLeoView('${view}')">${l}</button>`).join('') + '</p>' : '';
  const own = DEMO ? [] : await sb(`leo_master?kind=eq.${MASTER_KIND}&order=row_no`), g = DEMO ? DEMO_DATA[MASTER_KIND] : (await sb(`leo_sheet?kind=eq.${MASTER_KIND}&order=row_no`)).map(r => r.data);
  const rows = kataSortRows(own.length ? own.map(r => r.data) : g, MASTER_KIND);
  let cols = [...new Set([...g, ...rows].flatMap(Object.keys))].filter(c => c !== KATA_CARE_COL);
  if (MASTER_KIND === 'kata') cols = orderKataCols(cols);
  // 送迎の配慮：leo_child_care（児童ごと1つ）。型表の行には保存しない
  let CARE_ROWS = [];
  if (MASTER_KIND === 'kata') {
    CARE_ROWS = DEMO ? [{ child: '児童B', note: '（見本）助手席の後ろ。降車時は母へ直接引き渡し。' }] : await sb('leo_child_care?select=child,note').catch(() => []);
    cols = cols.concat([KATA_CARE_COL]);
  }
  const careMap = {};
  (CARE_ROWS || []).forEach(x => { const k = kataCareKey(x.child); if (k && !careMap[k]) careMap[k] = x.note || ''; });
  const careOf = r => careMap[kataCareKey(r['児童名'])] || '';
  const careCell = r => `<td><input class="kata-care" data-c="${KATA_CARE_COL}" data-kid="${esc(r['児童名'] ?? '')}" value="${esc(careOf(r))}" oninput="kataCareSync(this);fitMasterInput(this)"></td>`;
  // 型表の迎え担当・送り担当はプルダウン（在籍のレオ職員＋保護者）。祥先生は「横田　祥」に統一（2026-11-10）
  const kataDrv = MASTER_KIND === 'kata' && typeof driverOptionsHtml === 'function'
    ? [...await leoDriverNames().catch(() => []), '保護者'] : null;
  const title = MASTER_KIND === 'kata' ? '送迎 型表' : `${labels[MASTER_KIND]}の入力`;
  let kataWarn = '';
  if (MASTER_KIND === 'kata' && !DEMO) {
    const kids = await sb('leo_children?select=name').catch(() => []);
    const compact = n => String(n || '').replace(/\s+/g, '');
    const known = new Set((kids || []).map(k => compact(k.name)));
    const missing = [...new Set(rows.map(r => r['児童名']).filter(Boolean).filter(n => !known.has(compact(n))))];
    if (missing.length) kataWarn = `<p style="color:#c00">型表の「${missing.map(esc).join('、')}」は、まだ利用者情報に登録がありません。このままでは予定に入りません。保存すると、契約書があれば自動で登録して今日以降の予定に入れます。契約も無いときは、先に利用者情報へ登録してください。</p>`;
  }
  return `<h3>${title}</h3>${demoNote()}${tabs}
    ${MASTER_KIND === 'kata' ? '' : `<p class="note">${masterSheetNote(MASTER_KIND, own.length)}文字は切れずに全部出ます。窓が狭いときは表を横に滑らせてください。</p>`}${kataWarn}
    <div class="sheet-scroll"><table class="msheet"><tr><th class="ms-drag-h" title="行の左の ⠿ をつかんで動かすと並べ替えできます">↕</th>${cols.map(c => `<th data-c="${esc(c)}">${esc(MASTER_KIND === 'kata' ? kataColLabel(c) : c)}</th>`).join('')}</tr>${[...rows, {}].map(r => `<tr class="mrow"><td class="ms-drag" onpointerdown="msDragStart(event)" title="つかんだまま上下に動かすと、好きな行の間に入れられます">⠿</td>${cols.map(c => c === KATA_CARE_COL ? careCell(r) : `<td>${kataDrv && KATA_DRIVER_COLS[c] ? `<select class="kata-drv" data-c="${esc(c)}" style="min-width:9em">${driverOptionsHtml(kataDrv, r[c] ?? '')}</select>` : `<input data-c="${esc(c)}" value="${esc(r[c] ?? '')}" oninput="${MASTER_KIND === 'kata' && c === '児童名' ? 'kataCareKid(this);' : ''}fitMasterInput(this)">`}</td>`).join('')}</tr>`).join('')}</table></div>
    <button onclick="renderLeoView('${view}').then(()=>{})" style="display:none"></button><button onclick="addMasterRow()">＋ 行を足す</button> <button onclick="saveMaster()">保存</button><div id="ms_msg"></div>`;
}
// 型表などの入力欄。短い列は中身（曜日は1文字、時刻は HH:MM）に合わせ、見出しは折り返す。保存する中身は変えない。
function masterTextPx(text, font) {
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;';
  probe.style.font = font;
  probe.textContent = text || '';
  document.body.appendChild(probe);
  const w = probe.getBoundingClientRect().width;
  probe.remove();
  return w;
}
function masterFloorText(col) {
  const c = String(col || '');
  if (c === '曜日') return '月';
  if (c.includes('利用週')) return '毎週';
  if (/(開始|終了|時刻)$/.test(c)) return '00:00';
  if (/時間\(h\)/.test(c)) return '00.00';
  if (/(順|児童数)$/.test(c)) return '00';
  if (c === '保護者送迎') return '○';
  if (/署名|計画書作成/.test(c)) return '済';
  if (c === '現在の期') return '10期';
  if (c.includes('常勤')) return '非常勤';
  return 'あいう';
}
function masterPad(cs) {
  return (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) + (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0) + 2;
}
function masterBasis(col, value, font) {
  const floor = masterFloorText(col);
  return masterTextPx(value, font) > masterTextPx(floor, font) ? (value || floor) : floor;
}
function fitMasterSheet() {
  const table = document.querySelector('table.msheet');
  if (!table) return;
  const sample = table.querySelector('input');
  if (!sample) return;
  const cs = getComputedStyle(sample);
  const extra = masterPad(cs);
  const byCol = {};
  table.querySelectorAll('input').forEach(inp => {
    const col = inp.dataset.c || '';
    const basis = masterBasis(col, inp.value, cs.font);
    byCol[col] = Math.max(byCol[col] || 0, Math.ceil(masterTextPx(basis, cs.font) + extra + 4));
  });
  table.querySelectorAll('input').forEach(inp => { inp.style.width = byCol[inp.dataset.c] + 'px'; });
  table.querySelectorAll('th').forEach(th => {
    const w = byCol[th.dataset.c || th.textContent];
    if (!w) return;
    th.style.width = w + 'px';
    th.style.maxWidth = w + 'px';
  });
}
function fitMasterInput(el) {
  if (!el) return;
  const cs = getComputedStyle(el);
  const basis = masterBasis(el.dataset.c || '', el.value, cs.font);
  const need = Math.ceil(masterTextPx(basis, cs.font) + masterPad(cs) + 4);
  if (need > el.getBoundingClientRect().width + 1) el.style.width = need + 'px';
}
// 送迎の配慮：同じ児童の行をそろえる（画面だけ。保存は「保存」）
const kataCareRowKid = i => { const t = i.closest('tr.mrow'), k = t && t.querySelector('input[data-c="児童名"]'); return k ? k.value : (i.dataset.kid || ''); };
function kataCareSync(el) {
  const name = kataCareRowKid(el), kid = kataCareKey(name);
  el.dataset.kid = name;
  if (!kid) return;
  document.querySelectorAll('input.kata-care').forEach(i => {
    if (i !== el && kataCareKey(kataCareRowKid(i)) === kid && i.value !== el.value) i.value = el.value;
  });
}
// 児童名を書きかえたら、その児童の送迎の配慮を出す
function kataCareKid(el) {
  const tr = el.closest('tr.mrow'), c = tr && tr.querySelector('input.kata-care');
  if (!c) return;
  const kid = kataCareKey(el.value);
  c.dataset.kid = el.value;
  if (!kid) { c.value = ''; return; }
  const other = [...document.querySelectorAll('input.kata-care')].find(i => i !== c && kataCareKey(kataCareRowKid(i)) === kid);
  if (other) c.value = other.value;
}
// 型表の保存のときに、送迎の配慮を leo_child_care に保存（変わった児童だけ）
async function saveKataCare() {
  const inputs = [...document.querySelectorAll('tr.mrow input.kata-care')];
  if (!inputs.length) return '';
  const cur = await sb('leo_child_care?select=child,note');
  const byKey = {};
  (cur || []).forEach(x => { const k = kataCareKey(x.child); if (k && !(k in byKey)) byKey[k] = x; });
  const want = {};
  inputs.forEach(i => {
    const name = String(kataCareRowKid(i) || '').trim(), k = kataCareKey(name);
    if (k && !(k in want)) want[k] = { name, note: i.value.trim() };
  });
  const out = [];
  Object.entries(want).forEach(([k, w]) => {
    const old = byKey[k];
    if (old) { if (String(old.note || '').trim() !== w.note) out.push({ child: old.child, note: w.note || null }); }
    else if (w.note) out.push({ child: w.name, note: w.note });
  });
  if (out.length) await sb('leo_child_care?on_conflict=child', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(out) });
  return out.length ? `送迎の配慮を${out.length}人分保存しました。` : '';
}
function addMasterRow() {
  const t = document.querySelector('tr.mrow:last-child');
  const row = t.cloneNode(true);
  row.querySelectorAll('input, select.kata-drv').forEach(i => { i.value = ''; });
  t.parentNode.appendChild(row);
  fitMasterSheet();
}
// 行の並べ替え（2026-11-17）：左の ⠿ をつかんだまま上下に動かすと、好きな行の間に入る。マウスでも指でも同じ。「保存」で残る。
function msDragStart(ev) {
  const h = ev.currentTarget, row = h.closest('tr.mrow');
  if (!row || (ev.button != null && ev.button > 0)) return;
  ev.preventDefault();
  try { h.setPointerCapture(ev.pointerId); } catch (e) {}
  row.classList.add('ms-dragging');
  let moved = false, lastY = ev.clientY, timer = null;
  const place = y => {
    const rows = [...row.parentNode.querySelectorAll('tr.mrow')].filter(r => r !== row);
    for (const r of rows) {
      const b = r.getBoundingClientRect();
      if (y < b.top + b.height / 2) { if (row.nextElementSibling !== r) { r.parentNode.insertBefore(row, r); moved = true; } return; }
    }
    const last = rows[rows.length - 1];
    if (last && last.nextElementSibling !== row) { last.after(row); moved = true; }
  };
  const scroll = () => { const m = 60; if (lastY < m) window.scrollBy(0, -12); else if (lastY > innerHeight - m) window.scrollBy(0, 12); else return; place(lastY); };
  const mv = e => { lastY = e.clientY; place(e.clientY); };
  const up = () => {
    document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
    clearInterval(timer); row.classList.remove('ms-dragging');
    const m = $('ms_msg'); if (moved && m) m.textContent = '並べ替えました。「保存」を押すと残ります。' + (MASTER_KIND === 'kata' ? '（保存すると曜日ごとにまとまり、同じ曜日の中はこの順になります）' : '');
  };
  document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  timer = setInterval(scroll, 30);
}
// 型表は曜日（月→日）ごとにまとめる。同じ曜日の中は今の並びのまま。曜日が空・不明の行はうしろ（2026-11-13）
function kataSortRows(rows, kind) {
  if (kind !== 'kata') return rows;
  const rank = r => { const d = String((r || {})['曜日'] || '').trim().charAt(0); const i = d ? '月火水木金土日'.indexOf(d) : -1; return i < 0 ? 9 : i; };
  return rows.map((r, i) => [r, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(x => x[0]);
}
async function saveMaster() {
  const rows = kataSortRows([...document.querySelectorAll('tr.mrow')].map(tr => Object.fromEntries([...tr.querySelectorAll('input:not(.kata-care), select.kata-drv')].map(i => [i.dataset.c, i.value.trim()]).filter(([, v]) => v))).filter(o => Object.keys(o).length), MASTER_KIND);
  const m = $('ms_msg'); if (DEMO) { m.textContent = `見本モードなので保存しません（${rows.length}行）。`; return; }
  let careMsg = '';
  const saveCareCol = async () => { if (document.querySelector('tr.mrow input.kata-care')) { try { careMsg = await saveKataCare(); } catch (e) { careMsg = '送迎の配慮は保存できませんでした：' + e.message; } } };
  try { await sb(`leo_master?kind=eq.${MASTER_KIND}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
    if (rows.length) await sb('leo_master', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(rows.map((d, i) => ({ kind: MASTER_KIND, row_no: i + 1, data: d }))) });
    if (MASTER_KIND === 'kata') {
      try {
        const r = await sb('rpc/leo_kata_apply', { method: 'POST', body: JSON.stringify({}) });
        const bits = [`${rows.length}行を保存し、今日以降の予定に反映しました。`];
        if (r && Array.isArray(r.registered) && r.registered.length) bits.push('利用者情報へ登録：' + r.registered.map(x => x.name || x).join('、') + '。');
        if (r && Array.isArray(r.renamed) && r.renamed.length) bits.push('名前を揃えました：' + r.renamed.map(x => `${x.from}→${x.to}`).join('、') + '。');
        if (r && Array.isArray(r.unregistered) && r.unregistered.length) bits.push('まだ利用者情報にも契約にもいないため、予定に入れていません：' + r.unregistered.join('、') + '。先に利用者情報へ登録してください。');
        await saveCareCol();
        await kataRerender(bits.join('') + careMsg);
        return;
      } catch (e) { /* トリガーでも追従する。失敗しても型表自体は保存済み */ }
    }
    await saveCareCol();
    if (MASTER_KIND === 'kata') return kataRerender(`${rows.length}行を保存しました。` + careMsg);
    m.textContent = `${rows.length}行を保存しました。` + careMsg; } catch (e) { m.textContent = e.message + (careMsg ? '（' + careMsg + '）' : ''); }
}
// 保存後に画面を描き直して、曜日ごとの並びを見せる（メッセージは残す）
async function kataRerender(msg) {
  try { if (typeof renderLeoView === 'function' && document.body.classList.contains('wide-sheet')) await renderLeoView(/kata/.test(location.hash) ? 'kata' : 'master'); } catch (e) {}
  const m = $('ms_msg'); if (m) m.textContent = msg;
}
async function saveCare() {
  const rows = [...document.querySelectorAll('input.care')].map(i => ({ child: i.dataset.c, note: i.value.trim() || null })), m = $('ms_msg');
  if (DEMO) { m.textContent = '見本モードなので保存しません。'; return; }
  try { await sb('leo_child_care?on_conflict=child', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows) }); m.textContent = '保存しました。'; } catch (e) { m.textContent = e.message; }
}

// ===== 加算・人員の要件チェック（請求CSVの前に） =====
async function billChecks(nikki, flags) {
  const out = [], by = {}; nikki.filter(n => n.kind === '利用').forEach(n => (by[n.day] ||= new Set()).add(n.child));
  for (const [d, s] of Object.entries(by)) {
    if (s.size > 10) out.push(`${fmtDay(d)}：利用${s.size}人（定員10）。定員超過になっていないか確認`);
  }
  flags.filter(f => f.absent_support && !(f.absent_note || '').trim()).forEach(f => out.push(`${fmtDay(f.day)} ${f.child}：欠席時対応の記録内容が空です`));
  const ab = new Set(nikki.filter(n => n.kind === '欠席').map(n => n.day + n.child));
  flags.filter(f => f.absent_support && !ab.has(f.day + f.child)).forEach(f => out.push(`${fmtDay(f.day)} ${f.child}：欠席時対応の印があるが、日誌では欠席になっていません`));
  const nt = nikki.filter(n => n.kind === '利用' && (!n.start_time || !n.end_time)); nt.forEach(n => out.push(`${fmtDay(n.day)} ${n.child}：開始・終了時間がありません（算定できません）`));
  return out;
}

// ===== ① LINE報告の下書き（「活動記録 下書き（業務日誌用）」ドキュメントの置き換え） =====
// 書く→「LINE用にコピー」→公式LINEの1対1トークに貼って送る（送るのは職員。ポータルからは送らない）→ 日誌の活動記録（である調）はボットが作る
// 根因は Google日誌→leo_nikki の同期停止（box の leo_sync.py。2026-11 の FILES が無い）。同期の復旧はこの画面の範囲外。
// 日誌の写しが空の日だけ、暫定で予定（leo_events の kind=利用）から児童を出す。nikki に利用児童が1人でもいれば従来どおり日誌を優先し、予定は足さない。
const LEO_LINE_PLAN_NOTE = '日誌の写しがまだ無いので予定（型表）の児童です。';
function leoLineKidKey(s) { return String(s || '').replace(/[\s\u3000]/g, ''); }
function leoLineKids(nikkiRows, events) {
  const seen = new Set();
  const add = (name, into) => {
    const raw = String(name || '').trim();
    const key = leoLineKidKey(raw);
    if (!key || seen.has(key)) return;
    seen.add(key);
    into.push(raw);
  };
  const fromNikki = [];
  (nikkiRows || []).forEach(r => {
    if (!r || (r.kind && r.kind !== '利用')) return;
    add(r.child, fromNikki);
  });
  if (fromNikki.length) return { kids: fromNikki, source: 'nikki' };
  const fromPlan = [];
  (events || []).forEach(e => {
    if (!e || e.kind !== '利用' || !e.child || leoCalHidden(e)) return;
    add(e.child, fromPlan);
  });
  return { kids: fromPlan, source: fromPlan.length ? 'plan' : 'none' };
}
function leoLineKidsNote(source) {
  if (source === 'plan') return '';
  if (source === 'none') return '<p>この日の利用の子がいません。</p>';
  return '';
}
let LINE_DAY = today();
const LINE_DEMO = { kids: ['児童A', '児童B', '児童C'], drafts: [{ id: 1, day: today(), child: '児童A', body: '本日もありがとうございました。\n（見本）公園で鬼ごっこをして、たくさん走りました。おやつも完食です。\n職員X', author_name: '職員X', sent_line: true }],
  act: [{ day: today(), child: '児童A', text: '（見本）公園で鬼ごっこをし、たくさん走った。おやつは完食した。', source: 'ボット' }] };
LEO_VIEWS.line = async function () {
  let kids, drafts, act, kidSource = 'nikki';
  if (DEMO) { ({ kids, drafts, act } = LINE_DEMO); kidSource = kids.length ? 'nikki' : 'none'; }
  else {
    const [n, d, a, ev0, LEFT] = await Promise.all([
      sb(`leo_nikki?day=eq.${LINE_DAY}&kind=eq.利用&select=child&order=row_no`),
      sb(`leo_line_drafts?day=eq.${LINE_DAY}&order=updated_at.desc`),
      sb(`leo_activity?day=eq.${LINE_DAY}`),
      sb(`leo_events?day=eq.${LINE_DAY}&kind=eq.利用&select=day,kind,child,source,title,note&order=start_time.nullsfirst,id`).catch(() => []),
      loadLeftIndex()]);
    const evs = typeof filterEventsByLeft === 'function' ? filterEventsByLeft(ev0 || [], LEFT) : (ev0 || []);
    const picked = leoLineKids(n || [], evs);
    kids = picked.kids; kidSource = picked.source; drafts = d; act = a;
  }
  const A = Object.fromEntries(act.map(x => [x.child, x])), D = {}; drafts.forEach(x => (D[x.child] ||= x));
  const me = DEMO ? '職員X' : await myName();
  return `<h3>LINE報告を書く</h3><a href="https://chat.line.biz/U09e93081492c29e963d2bba78499043f" target="_blank" rel="noopener" style="display:block;background:#06c755;color:#fff;text-align:center;font-size:20px;font-weight:bold;padding:14px;border-radius:10px;text-decoration:none;margin:6px 0 12px">💬 公式LINEを開く（新しいタブ）</a>${demoNote()}
    <p class="ptabs"><button onclick="LINE_DAY=addDays(LINE_DAY,-1);renderLeoView('line')">← 前の日</button> <b>${fmtDay(LINE_DAY)}</b> <button onclick="LINE_DAY=addDays(LINE_DAY,1);renderLeoView('line')">次の日 →</button></p>
    <div style="margin:8px 0"><button id="ld_thr_b" onclick="LD_DAY=LINE_DAY;ldNotifyThreads()" style="font-size:17px;font-weight:bold;padding:10px 16px;margin-top:6px">🧵 Threads・インスタ・Googleマップ下書き作成（中村さん確認用）</button> <span id="ld_thr_m"></span></div>
    ${leoLineKidsNote(kidSource)}
    ${kids.map(k => { const d = D[k], a = A[k], id = 'ln_' + btoa(unescape(encodeURIComponent(k))).replace(/=/g, '');
      return `<details class="card" style="padding:0"><summary style="padding:14px;font-size:17px;cursor:pointer"><b>■${esc(k)}</b>　<small>${d ? (d.sent_line ? '✅ LINE送信済' : '✏️ 下書きあり') : '⬜ まだ'}${a ? '／日誌 ' + esc(a.source) : ''}</small></summary>
        <div style="padding:0 14px 14px"><textarea id="${id}" rows="30" style="width:100%;font-size:16px;box-sizing:border-box" placeholder="本日もありがとうございました。…">${esc(d ? d.body : '')}</textarea>
        <p class="note">最後の行に名前（${esc(me || '自分の名前')}）を入れてください。</p>
        <button onclick="saveLine('${esc(k)}','${id}',${d ? d.id : 'null'})">保存</button>
        <button onclick="copyLine('${id}','${esc(k)}',${d ? d.id : 'null'})">LINE用にコピー（送った印をつける）</button>
        ${a ? `<details style="margin-top:8px"><summary>日誌の活動記録（${esc(a.source)}）</summary><p style="white-space:pre-wrap">${esc(a.text)}</p></details>` : ''}<div style="display:flex;align-items:center;gap:8px;margin-top:6px"><div id="${id}_m" style="flex:1 1 0;min-width:8em"></div><button type="button" onclick="leoLineFold(this)" style="flex:0 0 auto;width:auto;max-width:40%;margin:0;padding:6px 14px;white-space:nowrap">▲ とじる</button></div></div></details>`; }).join('')}`;
};
function leoLineFold(btn) {
  const d = btn.closest('details'); if (!d) return; d.open = false;
  try { d.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { d.scrollIntoView(); }
};
async function saveLine(child, id, did) {
  const body = $(id).value.trim(), m = $(id + '_m'); if (!body) { m.textContent = '本文を書いてください。'; return; }
  if (DEMO) { m.textContent = '見本モードなので保存しません。'; return; }
  try { const name = await myName();
    if (did) await sb(`leo_line_drafts?id=eq.${did}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ body, updated_at: new Date().toISOString() }) });
    else { const r = await sb('leo_line_drafts', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ day: LINE_DAY, child, body, author_name: name }) }); if (r && r[0] && r[0].id) LINE_NEW_ID[id] = r[0].id; }
    await sb('rpc/leo_activity_from_drafts', { method: 'POST', body: JSON.stringify({ p_day: LINE_DAY }) });
    m.textContent = '保存し、日誌の活動記録へ転記しました。'; } catch (e) { m.textContent = e.message; }
}
const LINE_NEW_ID = {}; // 保存したばかりの下書きのid（再読み込み前でもコピーで送信済みの印をつけるため）
async function copyLine(id, child, did) {
  did = did || LINE_NEW_ID[id];
  const m = $(id + '_m'); try { await navigator.clipboard.writeText($(id).value); m.textContent = 'コピーしました。公式LINEのトークに貼って送ってください。'; } catch (e) { m.textContent = 'コピーできませんでした。長押しで選んでコピーしてください。'; }
  if (!DEMO && did) try { await sb(`leo_line_drafts?id=eq.${did}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ sent_line: true }) }); } catch (e) { }
}

// ===== 日誌（児童ごと・日ごと）：Google日誌の内容を読み取り表示＋職員の下書き（です・ます調）。11/1まで並行運転（日誌は読み取りだけ） =====
let DIA_DAY = today();
const DIA_DEMO = { rows: [{ child: '児童A', kind: '利用', start_time: '14:45', end_time: '17:00', pick_driver: '職員X', drop_driver: '職員Y', activity: '（見本）公園で鬼ごっこをした。' }], drafts: [{ child: '児童A', day: today(), body: '（見本）公園で鬼ごっこをしました。', author: '職員X' }] };
LEO_VIEWS.diary = async function () {
  let rows, drafts, act = [], flags = [];
  const bundle = await leoLoadDayBundle(DIA_DAY);
  if (DEMO) {
    ({ rows, drafts } = DIA_DEMO);
    rows = rows.concat([{ child: '児童D', kind: '欠席' }]);
    flags = leoDemoAbsFlags(DIA_DAY);
  } else {
    await leoRecordDay(DIA_DAY);
    const [n, d, a, f] = await Promise.all([
      sb(`leo_nikki?day=eq.${DIA_DAY}&kind=in.(利用,欠席)&order=row_no`),
      sb(`leo_diary_draft?day=eq.${DIA_DAY}`).catch(() => null),
      sb(`leo_activity?day=eq.${DIA_DAY}`).catch(() => []),
      sb(`leo_day_flags?day=eq.${DIA_DAY}&select=day,child,absent_support,absent_note`).catch(() => [])]);
    rows = n || []; drafts = d; act = a || []; flags = f || [];
  }
  const noTable = drafts === null; drafts = drafts || [];
  const D = Object.fromEntries(drafts.map(x => [x.child, x]));
  const A = Object.fromEntries(act.map(x => [ldNN(x.child), x]));
  const meals = leoMealByChild(bundle.meals);
  const idOf = k => 'dr_' + btoa(unescape(encodeURIComponent(k))).replace(/=/g, '');
  const kinds = DEMO ? (DEMO_BILL.kids || []) : await leoChildKinds();
  const left = await loadLeftIndex();
  const choices = leoAbsChoices(rows, kinds, left, DIA_DAY);
  const absStaff = await leoDriverNames().catch(() => []);
  return `<h3>日誌（児童ごと）</h3>${demoNote()}
    <p class="ptabs"><button onclick="DIA_DAY=addDays(DIA_DAY,-1);renderLeoView('diary')">← 前の日</button> <b>${fmtDay(DIA_DAY)}</b> <button onclick="DIA_DAY=addDays(DIA_DAY,1);renderLeoView('diary')">次の日 →</button></p>
    <p class="note">ポータルの日誌が正です。下書きも食事も、この画面で保存できます（元のGoogleシートは使いません）。予定の利用児童を日誌に出します。欠席の子は、欠席時対応をここに書いて保存します。加算対応をしたときは、話した内容が必要です。LINE報告を保存すると、活動記録がここに入ります（である調のボット文があればそれを使い、無ければ補います）。下書きを保存しても活動記録に入ります。出席・欠席はサービス提供実績へ自動で載ります。国保連は簡易入力への手打ちです。迎え・送りの名前は届け出上の担当です。</p>
    ${leoDayLogHtml(DIA_DAY, bundle.log, 'dr', bundle.missing)}
    ${noTable ? '<p style="color:#c00">下書きの保存場所がまだありません（管理者が準備中です）。</p>' : ''}
    ${rows.map(r => { const k = r.child;
      if (r.kind === '欠席') return leoAbsCardHtml(k, leoAbsFlag(flags, k), true, DIA_DAY, absStaff);
      const d = D[k], id = idOf(k), a = A[ldNN(k)], actText = (a && a.text) || r.activity, actSrc = a ? a.source : (r.activity ? '日誌から' : '');
      const mealRec = meals[leoMealNorm(k)];
      return `<details class="card" style="padding:0"><summary style="padding:14px;font-size:17px;cursor:pointer"><b>■${esc(k)}</b>　<small>${esc(r.kind)}${r.start_time ? ' ' + esc(r.start_time) + '〜' + esc(r.end_time || '') : ''}／食事 ${esc((mealRec && mealRec.meal) || '未記入')}／${d ? '✏️ 下書きあり' : '⬜ 下書きなし'}${actSrc ? '／活動 ' + esc(actSrc) : ''}</small></summary>
        <div style="padding:0 14px 14px"><p class="note">迎え：${esc(filingDriverName(r.pick_driver, DIA_DAY) || '-')}　送り：${esc(filingDriverName(r.drop_driver, DIA_DAY) || '-')}</p>
        ${actText ? `<p style="white-space:pre-wrap"><b>日誌の活動記録${actSrc ? '（' + esc(actSrc) + '）' : ''}</b><br>${esc(actText)}</p>` : '<p class="note">日誌の活動記録は、まだありません。</p>'}
        <div id="${id}_meal">${leoMealBox(k, meals[leoMealNorm(k)], r, false)}</div>
        <b>下書き（です・ます調）</b>${d ? `<small>　${esc(d.author || '')}</small>` : ''}
        <textarea id="${id}" rows="30" style="width:100%;font-size:16px;box-sizing:border-box" ${noTable ? 'disabled' : ''}>${esc(d ? d.body : '')}</textarea>
        <button ${noTable ? 'disabled' : ''} onclick="saveDiary('${esc(k)}','${id}')">保存</button><div id="${id}_m"></div></div></details>`; }).join('') || '<p>この日の日誌に児童はいません。</p>'}
    ${leoAbsAddHtml('dr', DIA_DAY, choices)}`;
};
async function saveDiary(child, id) {
  const body = $(id).value.trim(), m = $(id + '_m');
  const box = document.getElementById(id + '_meal');
  const mealForm = box ? leoReadMealBoxes(box)[0] : null;
  const mealV = mealForm ? leoMealBody(mealForm) : { err: [], body: null };
  if (mealV.err.length) { m.textContent = mealV.err[0]; return; }
  if (!body && !mealForm) { m.textContent = '本文を書いてください。'; return; }
  if (DEMO) { m.textContent = '見本モードなので保存しません。'; return; }
  try { const author = await myName();
    if (body) {
      await sb('leo_diary_draft?on_conflict=child,day', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ child, day: DIA_DAY, body, author, updated_at: new Date().toISOString() }) });
      await sb('rpc/leo_activity_from_drafts', { method: 'POST', body: JSON.stringify({ p_day: DIA_DAY }) });
    }
    if (mealForm) {
      const err = await leoUpsertMeals(DIA_DAY, [mealForm]);
      if (err.length) { m.textContent = err[0]; return; }
    }
    m.textContent = body ? '保存し、日誌の活動記録へ転記しました。食事の記録も保存しました。' : '食事の記録を保存しました。'; } catch (e) { m.textContent = e.message; }
}

// ===== LINEの下書き（トップのタブ）：利用児童ごとに報告文を書く → leo_line_drafts ＋ 日誌の活動記録（leo_activity）へ自動転記 =====
// 以前は leo_diary_draft だけに保存しており転記されなかった。表示は旧下書きも読む（初回保存で転記元へ移す）。
let LD_DAY = today();
const ldId = k => 'ld_' + btoa(unescape(encodeURIComponent(k))).replace(/=/g, '');
function ldMergeDrafts(lineDrafts, diaryDrafts) {
  const D = {};
  (diaryDrafts || []).forEach(x => { D[ldNN(x.child)] = { child: x.child, body: x.body, author: x.author || '', lineId: null }; });
  (lineDrafts || []).forEach(x => {
    const k = ldNN(x.child), cur = D[k];
    if (!cur || !cur.lineId || (x.updated_at && (!cur.updated_at || x.updated_at >= cur.updated_at)))
      D[k] = { child: x.child, body: x.body, author: x.author_name || x.author || '', lineId: x.id, updated_at: x.updated_at, sent_line: !!x.sent_line };
  });
  return D;
}
LEO_VIEWS.linedraft = async function () {
  let kids, D = {}, act = [], noTable = false, kidSource = 'nikki';
  if (DEMO) {
    kids = ['児童A', '児童B', '児童C'];
    D = ldMergeDrafts([{ id: 1, child: '児童A', body: '（見本）本日もありがとうございました。公園で鬼ごっこをしました。\n職員X', author_name: '職員X', updated_at: '9' }], []);
    act = [{ child: '児童A', text: '（見本）公園で鬼ごっこをした。', source: '自動（簡易）' }];
  } else {
    const [n, line, diary, a, ev0, LEFT] = await Promise.all([
      sb(`leo_nikki?day=eq.${LD_DAY}&kind=eq.利用&select=child,row_no&order=row_no`),
      sb(`leo_line_drafts?day=eq.${LD_DAY}&order=updated_at.desc`).catch(() => null),
      sb(`leo_diary_draft?day=eq.${LD_DAY}`).catch(() => []),
      sb(`leo_activity?day=eq.${LD_DAY}`).catch(() => []),
      sb(`leo_events?day=eq.${LD_DAY}&kind=eq.利用&select=day,kind,child,source,title,note&order=start_time.nullsfirst,id`).catch(() => []),
      loadLeftIndex()]);
    if (line === null) noTable = true;
    const evs = typeof filterEventsByLeft === 'function' ? filterEventsByLeft(ev0 || [], LEFT) : (ev0 || []);
    const picked = leoLineKids(n || [], evs);
    kids = picked.kids; kidSource = picked.source;
    D = ldMergeDrafts(line || [], diary || []);
    act = a || [];
  }
  const A = Object.fromEntries(act.map(x => [ldNN(x.child), x]));
  const done = kids.filter(k => D[ldNN(k)]).length;
  return `<h3>✉️ LINEの下書き</h3><a href="https://chat.line.biz/U09e93081492c29e963d2bba78499043f" target="_blank" rel="noopener" style="display:block;background:#06c755;color:#fff;text-align:center;font-size:20px;font-weight:bold;padding:14px;border-radius:10px;text-decoration:none;margin:6px 0 12px">💬 公式LINEを開く（新しいタブ）</a>${demoNote()}
    <p class="ptabs"><button onclick="LD_DAY=addDays(LD_DAY,-1);renderLeoView('linedraft')">← 前の日</button> <input type="date" value="${LD_DAY}" onchange="if(this.value){LD_DAY=this.value;renderLeoView('linedraft')}" style="font-size:16px"> <button onclick="LD_DAY=addDays(LD_DAY,1);renderLeoView('linedraft')">次の日 →</button> <button onclick="LD_DAY=today();renderLeoView('linedraft')">今日</button></p>
    <p style="font-size:18px"><b>${fmtDay(LD_DAY)}：${done} / ${kids.length}人 書けました</b>${kids.length - done ? `（まだ：${kids.filter(k => !D[ldNN(k)]).map(esc).join('、')}）` : kids.length ? ' ✅ 全員書けました' : ''}</p>
    <div style="margin:8px 0">
      <button id="ld_thr_b" onclick="ldNotifyThreads()" style="font-size:17px;font-weight:bold;padding:10px 16px;margin-top:6px">🧵 Threads・インスタ・Googleマップ下書き作成（中村さん確認用）</button> <span id="ld_thr_m"></span></div>
    ${noTable ? '<p style="color:#c00">保存場所の準備ができていません（管理者が leo_line_drafts / leo_activity_from_drafts を用意してください）。</p>' : ''}
    ${leoLineKidsNote(kidSource)}
    ${kids.map(k => { const d = D[ldNN(k)], a = A[ldNN(k)], id = ldId(k), did = d && d.lineId != null ? d.lineId : 'null';
      return `<div class="card"><b style="font-size:17px">■${esc(k)}</b>　<span id="${id}_s">${d ? (d.sent_line ? '✅ LINE送信済' : '✅ 書いた') : '⬜ まだ'}</span>${d && d.author ? `<small>　${esc(d.author)}</small>` : ''}${a ? `　<small id="${id}_a">／日誌 ${esc(a.source)}</small>` : `<small id="${id}_a"></small>`} <button id="${id}_open" style="display:none" onclick="ldFold('${id}',false)">開く</button>
        <div id="${id}_w"><textarea id="${id}" rows="30" style="width:100%;font-size:16px;box-sizing:border-box;margin-top:6px" ${noTable ? 'disabled' : ''} oninput="ldDirty('${id}')">${esc(d ? d.body : '')}</textarea>
        <button ${noTable ? 'disabled' : ''} onclick="ldSave('${esc(k)}','${id}',${did})">保存</button>
        <button id="${id}_c" onclick="ldCopy('${id}',${did})">コピー</button> <span id="${id}_cm" style="color:#080"></span> <span id="${id}_m"></span>
        <div style="margin-top:6px"><button onclick="ldFold('${id}',true)">閉じる</button></div>
        ${a ? `<details style="margin-top:8px"><summary>日誌の活動記録（${esc(a.source)}）</summary><p style="white-space:pre-wrap">${esc(a.text)}</p></details>` : ''}</div></div>`; }).join('')}`;
};
// 児童ごとの下書きをたたむ／開く（画面の表示だけ。保存はしない）
function ldFold(id, close) {
  const w = $(id + '_w'), o = $(id + '_open'); if (!w || !o) return;
  w.style.display = close ? 'none' : ''; o.style.display = close ? '' : 'none';
}
// 「Threads下書き作成」: Supabase の Edge Function notify-threads-draft へ。秘密はブラウザに置かない
async function ldNotifyThreads(retried) {
  const b = $('ld_thr_b'), m = $('ld_thr_m'); if (!b || b.disabled) return;
  if (DEMO) { m.style.color = '#c60'; m.textContent = '見本モードなので送りません。'; return; }
  b.disabled = true; m.style.color = '#666'; m.textContent = '送信中…';
  let ok = false;
  try {
    let s = JSON.parse(localStorage.getItem('sess') || '{}');
    if (s.exp && s.exp < Date.now() + 30000 && !retried) { if (await refreshSess()) s = JSON.parse(localStorage.getItem('sess') || '{}'); }
    const r = await fetch(C.supabaseUrl + '/functions/v1/notify-threads-draft', { method: 'POST',
      headers: { apikey: C.supabaseKey, Authorization: 'Bearer ' + (s.token || ''), 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: LD_DAY }) });
    if (r.status === 401 && !retried && await refreshSess()) { b.disabled = false; return ldNotifyThreads(true); }
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) { ok = true; m.style.color = j.warning ? '#c60' : '#080'; m.textContent = j.warning ? ('△ ' + j.warning) : '✔ 送信しました。下書きはleo@に届きます'; }
    else { m.style.color = '#c00'; m.textContent = j.error || ('送信できませんでした（' + r.status + '）'); }
  } catch (e) { m.style.color = '#c00'; m.textContent = '送信に接続できませんでした。もう一度押してください'; }
  setTimeout(() => { b.disabled = false; }, ok ? 8000 : 3000);
}
function ldDirty(id) { const m = $(id + '_m'); m.style.color = '#c60'; m.textContent = '● 未保存'; }
async function ldSave(child, id, did) {
  const body = $(id).value.trim(), m = $(id + '_m'); if (!body) { m.style.color = '#c00'; m.textContent = '本文を書いてください。'; return; }
  if (DEMO) { m.textContent = '見本モードなので保存しません。'; return; }
  try {
    const author = await myName();
    if (did) await sb(`leo_line_drafts?id=eq.${did}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ body, updated_at: new Date().toISOString() }) });
    else { const r = await sb('leo_line_drafts', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ day: LD_DAY, child, body, author_name: author }) }); if (r && r[0] && r[0].id) LINE_NEW_ID[id] = r[0].id; }
    // 旧画面・日誌（児童ごと）と共有するため diary_draft にも残す（無くても転記は進む）
    try { await sb('leo_diary_draft?on_conflict=child,day', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ child, day: LD_DAY, body, author, updated_at: new Date().toISOString() }) }); } catch (e) { }
    await sb('rpc/leo_activity_from_drafts', { method: 'POST', body: JSON.stringify({ p_day: LD_DAY }) });
    m.style.color = '#080'; m.textContent = '✔ 保存し、日誌の活動記録へ転記しました';
    $(id + '_s').textContent = '✅ 書いた';
    const aa = $(id + '_a'); if (aa) aa.textContent = '／日誌 自動（簡易）';
  } catch (e) { m.style.color = '#c00'; m.textContent = '保存できません：' + e.message; }
}
async function ldCopy(id, did) {
  did = did || LINE_NEW_ID[id];
  const cm = $(id + '_cm'), b = $(id + '_c');
  try { await navigator.clipboard.writeText($(id).value); cm.style.color = '#080'; cm.textContent = 'コピーしました'; b.textContent = 'コピーしました ✔'; }
  catch (e) { cm.style.color = '#c00'; cm.textContent = 'コピーできません。文字を長押しで選んでコピーしてください'; return; }
  if (!DEMO && did) try { await sb(`leo_line_drafts?id=eq.${did}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ sent_line: true }) }); $(id + '_s').textContent = '✅ LINE送信済'; } catch (e) { }
  setTimeout(() => { cm.textContent = ''; b.textContent = 'コピー'; }, 5000);
}
function leoEditing() {
  let hash = '';
  try { hash = decodeURIComponent((typeof location !== 'undefined' && location.hash) || ''); } catch (e) { hash = (typeof location !== 'undefined' && location.hash) || ''; }
  if (typeof window !== 'undefined' && window.SG_EDIT && /^#leo\/day\//.test(hash)) return true;
  if (typeof CAL !== 'undefined' && CAL && CAL.edit && (hash === '#leo/cal' || hash === '#leo/sougei' || /^#leo\/(day|sougei)\//.test(hash))) return true;
  if (typeof window !== 'undefined' && window.SG_EDIT && (hash === '#leo/sougei' || /^#leo\/sougei\//.test(hash))) return true;
  return false;
}
function leoViewsLive() {
  if (leoEditing()) return;
  if (typeof location === 'undefined') return;
  let hash = '';
  try { hash = decodeURIComponent(location.hash || ''); } catch (e) { hash = location.hash || ''; }
  if (hash === '#leo' || hash === '#leo/') {
    if (typeof leoHomeCal === 'function') leoHomeCal();
    if (typeof leoHomeStatus === 'function') leoHomeStatus();
    return;
  }
  // 送迎（#leo/sougei・#leo/sougeiall・#leo/day/…）と児童の利用・送迎予定（#leo/cal）は自動で読み込み直さない（齊藤さん指定 2026-11-13）。統合した送迎画面も同じ。
  const view = hash.match(/^#leo\/kids$/);
  if (view && typeof renderLeoView === 'function') renderLeoView(view[1]);
}
function leoCalWatch() {
  if (typeof document === 'undefined' || typeof window === 'undefined' || window._leoCalWatch) return;
  window._leoCalWatch = true;
  const kick = () => { if (document.visibilityState === 'hidden') return; leoViewsLive(); };
  if (typeof document.addEventListener === 'function') document.addEventListener('visibilitychange', kick);
  if (typeof window.addEventListener === 'function') window.addEventListener('focus', kick);
  if (typeof setInterval === 'function') setInterval(kick, 120000);
}
try { leoCalWatch(); } catch (e) { /* 画面が無いとき */ }

// 日誌：運転手を変えたら、となりの「車」の欄もすぐ変える（保存はDB側で運転手から決まる）
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('change', ev => {
  const t = ev.target;
  if (!t || !t.classList || !t.classList.contains('nk-driver')) return;
  const box = t.closest('label') && t.closest('label').nextElementSibling;
  const car = box && box.querySelector && box.querySelector('input.nk-car');
  if (car) car.value = leoCarFor(t.value, '') || '';
});
