// 報告。1日1回・1行でOK。管理者（can_manage）は朝の1画面で確認。
// データ: staff_report / staff_todo / staff_roster()（supabase/staff_report.sql）
const SR = { staleDays: 3, tab: null };
const srToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' });
const srAgo = d => Math.floor((Date.now() - new Date(d).getTime()) / 864e5);
const srST = { open: '未着手', doing: '進行中', done: '完了' };
async function srRpc(fn) { const s = JSON.parse(localStorage.getItem('sess') || '{}'); const r = await fetch(C.supabaseUrl + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: C.supabaseKey, Authorization: 'Bearer ' + s.token, 'Content-Type': 'application/json' }, body: '{}' }); if (!r.ok) throw new Error('読み込めませんでした（' + r.status + '）'); return r.json(); }
// 保護者アンケートの返事待ち（レオの今日やることから出た依頼）は、リンクを送ってから7日たつまで「あなたへのお知らせ」「私への依頼」に出さない。
// 題名の（N日経過）は依頼を出した日のまま止まるので、leo_link_sends（kind=mon）の送った日から今日までの日数を数え直す。
const SR_WAIT_DAYS = 7;
const SR_AUTO_NOTE = '「🔄 自動で済」の依頼は、終わったことがポータルのデータで分かると、開いたときに自動で「済」になります（保護者の実績確認・月末チェック・実費請求・個別支援計画・受給者証の日付・ヒヤリハットなど）。ほかの依頼は、終わったら「済」にしてください。';
const SR_WAIT_RE = /^(.+?)さん[\s　]+保護者アンケートの返事待ち（(\d+)日経過）/;
const srJstDay = d => new Date(new Date(d).getTime() + 9 * 3600000).toISOString().slice(0, 10);
const srDayDiff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
function srSurveyDays(x, sends, today) {
  const m = SR_WAIT_RE.exec((x && x.title) || ''); if (!m) return null;
  const nm = m[1].replace(/[\s　]/g, '');
  const S = (sends || []).filter(s => s && s.sent_at && String(s.child || '').replace(/[\s　]/g, '') === nm).sort((a, b) => Date.parse(a.sent_at) - Date.parse(b.sent_at));
  if (S.length) { const term = S[S.length - 1].term, f = S.find(s => s.term === term) || S[S.length - 1]; return srDayDiff(srJstDay(f.sent_at), today); }
  // 送った記録が読めないときは、題名の日数に依頼が届いてからの日数を足す
  return Number(m[2]) + (x.created_at ? Math.max(0, srDayDiff(srJstDay(x.created_at), today)) : 0);
}
function srApplySurveyWait(list, sends, today) {
  return (list || []).filter(x => { const d = srSurveyDays(x, sends, today); if (d === null) return true;
    x.title = x.title.replace(/（\d+日経過）/, `（${d}日経過）`); return d >= SR_WAIT_DAYS; });
}
async function srSurveyWaitFilter(list) {
  if (!(list || []).some(x => x && SR_WAIT_RE.test(x.title || ''))) return list || [];
  let sends = []; try { sends = await sb('leo_link_sends?kind=eq.mon&select=child,term,sent_at&order=sent_at'); } catch (e) { }
  return srApplySurveyWait(list, sends, srToday());
}
function srMe() { const s = JSON.parse(localStorage.getItem('sess') || '{}'); return JSON.parse(atob(s.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub; }
async function renderReport() {
  const back = `<button class="back" onclick="location.hash=''">← トップへ</button>`;
  if (DEMO) return $('view').innerHTML = back + '<h3>私への依頼</h3>' + demoNote() + '<p>見本モードでは表示しません。</p>';
  $('view').innerHTML = '<p>読み込み中…</p>';
  try {
    const me = srMe(), day = srToday();
    const [reps, todos0] = await Promise.all([sb(`staff_report?staff=eq.${me}&order=day.desc&limit=7`), sb(`staff_todo?assignee=eq.${me}&status=neq.done&order=due.asc.nullslast,created_at`)]);
    const au = typeof taAuto === 'function' ? await taAuto(todos0) : { open: todos0, done: [] }; // 終わりがデータで分かる依頼は自動で済にする（todo_auto.js）
    const todos = await srSurveyWaitFilter(au.open);
    const taHtml = typeof taBannerHtml === 'function' ? taBannerHtml(au.done) : '', taRecent = typeof taRecentHtml === 'function' ? await taRecentHtml(me) : '';
    const t = reps.find(r => r.day === day);
    $('view').innerHTML = back + `<div id="chair_msg">${typeof chairMsgHtml === 'function' ? await chairMsgHtml() : ''}</div><h3>今日の報告</h3>
      <div class="card">
      <button onclick="srSend(true)" style="font-size:20px;padding:14px 24px;width:100%">問題なし</button>
      <p>または1行でOK：<textarea id="sr_b" rows="3" maxlength="2000" style="width:100%;font-size:16px" placeholder="今日やったこと">${esc(t && !t.no_problem ? t.body || '' : '')}</textarea></p>
      <p>困りごと（あれば）：<textarea id="sr_t" rows="2" maxlength="2000" style="width:100%;font-size:16px">${esc(t?.trouble || '')}</textarea></p>
      <button onclick="srSend(false)" style="font-size:18px;padding:10px 24px">送る</button> <span id="sr_m" class="note"></span></div>
      <h3>私への依頼</h3>${taHtml}<p class="note">${SR_AUTO_NOTE}</p>${todos.length ? todos.map(x => `<div class="card"><b>${esc(x.title)}</b>${typeof taAutoCapable === 'function' && taAutoCapable(x.source_key) ? ' <small class="badge" title="終わりがポータルのデータで分かるので、開いたときに自動で済になります">🔄 自動で済</small>' : ''}${x.link && /^#[\w/-]*$/.test(x.link) ? ` <a href="${x.link}">${x.link.startsWith('#taxcal') ? '→ 税カレンダーで添付・済' : '→ 開いて直す'}</a>` : ''}${x.due ? `<small>　期限 ${esc(x.due)}</small>` : ''}${x.note && typeof taNoteText === 'function' ? `<br><small class="note">メモ：${esc(taNoteText(x))}</small>` : ''}
        <p><select id="st_${x.id}" onchange="srTodo(${x.id})">${Object.entries(srST).map(([k, v]) => `<option value="${k}"${k === x.status ? ' selected' : ''}>${v}</option>`).join('')}</select>
        <input id="sn_${x.id}" maxlength="1000" placeholder="一言（任意）" value="${esc(x.note || '')}" style="width:60%" onchange="srTodo(${x.id})"> <span id="sm_${x.id}" class="note"></span></p></div>`).join('') : '<p>いまの指示はありません。</p>'}
      ${taRecent}<h3>最近の報告</h3>${reps.map(r => `<p>${esc(r.day)}　${r.no_problem ? '問題なし' : esc(r.body || '')}${r.trouble ? '　⚠️' + esc(r.trouble) : ''}</p>`).join('') || '<p>まだありません。</p>'}`;
  } catch (e) { $('view').innerHTML = back + `<p>${esc(e.message)}</p>`; }
}
async function srSend(np) {
  const b = $('sr_b').value.trim(), tr = $('sr_t').value.trim(), m = $('sr_m');
  if (!np && !b && !tr) { m.textContent = '1行入れるか「問題なし」を押してください。'; return; }
  try { await sb('staff_report?on_conflict=staff,day', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ day: srToday(), no_problem: np, body: np ? null : b || null, trouble: tr || null, updated_at: new Date().toISOString() }) });
    renderReport(); } catch (e) { m.textContent = e.message; }
}
async function srTodo(id) {
  const m = $('sm_' + id); try { await sb('staff_todo?id=eq.' + id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: $('st_' + id).value, note: $('sn_' + id).value.trim() || null }) }); m.textContent = '保存しました'; if ($('st_' + id).value === 'done') setTimeout(renderReport, 600); } catch (e) { m.textContent = e.message; }
}
// 管理者の朝の1画面
async function renderReportAdmin() {
  const back = `<button class="back" onclick="location.hash=''">← トップへ</button>`;
  if (DEMO) return $('view').innerHTML = back + '<h3>報告（朝の確認）</h3>' + demoNote() + '<p>見本モードでは表示しません。</p>';
  $('view').innerHTML = '<p>読み込み中…</p>';
  try {
    const day = srToday(), since = new Date(Date.now() - 14 * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' });
    const [ros, reps, todos0] = await Promise.all([srRpc('staff_roster'), sb(`staff_report?day=gte.${since}&order=day.desc`), sb('staff_todo?status=neq.done&order=due.asc.nullslast,updated_at')]);
    const todos = typeof taAuto === 'function' ? (await taAuto(todos0)).open : todos0; // 自動で済にできる依頼は済にしてから数える
    const nm = Object.fromEntries(ros.map(r => [r.user_id, r.name])), targets = ros.filter(r => r.daily_report);
    const today = reps.filter(r => r.day === day), have = new Set(today.map(r => r.staff));
    const miss = targets.filter(r => !have.has(r.user_id));
    const last = id => reps.find(r => r.staff === id)?.day;
    const stale = todos.filter(x => srAgo(x.updated_at) >= SR.staleDays || (x.due && x.due < day));
    const troubles = reps.filter(r => r.trouble && srAgo(r.day + 'T00:00:00+09:00') <= 7);
    const sec = (h, c) => `<div class="card"><h4>${h}</h4>${c}</div>`;
    $('view').innerHTML = back + `<h3>報告（朝の確認）　${esc(day)}</h3>
      ${sec(`📭 今日まだ報告がない人（${miss.length}／${targets.length}）`, miss.length ? miss.map(r => `<p>${esc(r.name)}　<small>最後の報告：${esc(last(r.user_id) || '14日以内なし')}</small></p>`).join('') : '<p>全員報告済みです。</p>')}
      ${sec(`⏳ 動いていないToDo（${stale.length}）`, stale.length ? stale.map(x => `<p>${esc(nm[x.assignee] || '？')}：<b>${esc(x.title)}</b>　<small>${srST[x.status]}・${srAgo(x.updated_at)}日動きなし${x.due ? '・期限 ' + esc(x.due) : ''}${x.due && x.due < day ? ' ⚠️期限切れ' : ''}</small> <button class="back" onclick="srDel(${x.id})">消す</button></p>`).join('') : '<p>ありません。</p>')}
      ${sec(`🆘 スタッフの困りごと（直近7日 ${troubles.length}）`, troubles.length ? troubles.map(r => `<p>${esc(nm[r.staff] || '？')}　<small>${esc(r.day)}</small><br>${esc(r.trouble)}</p>`).join('') : '<p>ありません。</p>')}
      ${sec(`✅ 今日の報告（${today.length}）`, today.map(r => `<p>${esc(nm[r.staff] || '？')}：${r.no_problem ? '問題なし' : esc(r.body || '')}</p>`).join('') || '<p>まだありません。</p>')}
      <p class="note">全ToDo（未完了 ${todos.length}）は動きなし ${SR.staleDays} 日以上か期限切れのものだけ上に出しています。</p>`;
  } catch (e) { $('view').innerHTML = back + `<p>${esc(e.message)}（管理者のみ見られます）</p>`; }
}
async function srAdd() {
  const t = $('ta_t').value.trim(), m = $('ta_m'); if (!t) { m.textContent = '内容を入れてください。'; return; }
  try { await sb('staff_todo', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ assignee: $('ta_who').value, title: t, due: $('ta_d').value || null }) }); (document.getElementById('ch_rep') ? chairReport() : renderReportAdmin()); } catch (e) { m.textContent = e.message; }
}
async function srDel(id) { if (!confirm('このToDoを消しますか')) return; try { await sb('staff_todo?id=eq.' + id, { method: 'DELETE' }); (document.getElementById('ch_rep') ? chairReport() : renderReportAdmin()); } catch (e) { alert(e.message); } }

// 総合トップの「報告」に、自分宛ての未完了の指示の数を出す
async function todoBadge() {
  if (DEMO) return;
  try { const me = srMe(); let t0 = await sb(`staff_todo?assignee=eq.${me}&status=eq.open&select=id,title,created_at,source_key,note,status,assignee`); if (typeof taAuto === 'function') t0 = (await taAuto(t0)).open; const t = await srSurveyWaitFilter(t0);
    const a = document.querySelector('a[href="#report"]'); if (a && t.length && !a.querySelector('.badge')) a.insertAdjacentHTML('afterbegin', `<span class="badge">新しい指示 ${t.length}</span>`);
  } catch (e) { }
}

// レオのホームの上に「私への依頼」（自分宛ての未完了）を出す
async function myTodoBox() {
  const el = document.getElementById('my_todo'); if (!el || DEMO || typeof sb !== 'function') return;
  try { let t0 = await sb(`staff_todo?assignee=eq.${srMe()}&status=neq.done&order=due.asc.nullslast,created_at&select=id,title,link,due,status,created_at,source_key,note,assignee`); const au = typeof taAuto === 'function' ? await taAuto(t0) : { open: t0, done: [] }; const t = await srSurveyWaitFilter(au.open);
    el.innerHTML = (typeof taBannerHtml === 'function' ? taBannerHtml(au.done) : '') + (t.length ? `<h3 class="nx">📌 私への依頼（${t.length}）</h3>` + t.map(x => { const ok = x.link && /^#[\w/-]*$/.test(x.link);
      return `<a class="card" href="${ok ? x.link : '#report'}" style="display:block;text-decoration:none;color:#222;border-left:6px solid #d33"><b>${esc(x.title)}</b>${typeof taAutoCapable === 'function' && taAutoCapable(x.source_key) ? '<small>　🔄 自動で済</small>' : ''}${x.due ? `<small>　期限 ${esc(x.due)}</small>` : ''}${x.status === 'doing' ? '<small>　やっている</small>' : ''}</a>`; }).join('') + '<p class="note">終わったら <a href="#report">私への依頼</a> で「済」にしてください。<small>「🔄 自動で済」の依頼は、終わると自動で済になります。</small></p>' : '');
  } catch (e) { }
}

// 総合トップの「あなたへのお知らせ」（旧「私のやること」）：自分宛ての未完了の依頼。未着手(open)は「新」、期限切れ・今日は赤
// 依頼が0件の人（多くの現場職員）には枠ごと出さない。依頼が1件でもあれば出す（職員への指示はポータルの依頼で出すため）
// お知らせの各行：押すとその場で中身が開き、「進行中」「済」をその場で押せる（私への依頼の srTodo と同じ staff_todo の status を PATCH）
const HTODO = { list: [], open: null, undo: null, today: '', setCount: null, show: null, auto: [] };
function htMeta(x) {
  const today = HTODO.today, od = x.due && x.due <= today;
  return [x.office ? esc(x.office) : '', x.due ? `<span class="${od ? 'ht-over' : ''}">期限 ${esc(x.due.slice(5).split('-').map(Number).join('/'))}${x.due < today ? '（過ぎています）' : x.due === today ? '（今日）' : ''}</span>` : '', x.status === 'doing' ? 'やっている' : '未着手'].filter(Boolean).join('・');
}
function htItem(x) {
  const ok = x.link && /^#[\w/-]*$/.test(x.link), on = HTODO.open === x.id;
  const made = x.created_at ? new Date(new Date(x.created_at).getTime() + 9 * 3600000).toISOString().slice(5, 10).split('-').map(Number).join('/') : '';
  return `<div class="ht-item${on ? ' on' : ''}" id="hti_${x.id}"><div class="ui-list-row ht-row" role="button" tabindex="0" aria-expanded="${on}" onclick="htToggle(${x.id})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();htToggle(${x.id})}">${x.status === 'open' ? '<span class="ui-badge">新</span>' : ''}<span class="ht-t"><b>${esc(x.title)}</b><small>${htMeta(x)}</small></span><span class="ht-arr" aria-hidden="true">${on ? '⌄' : '›'}</span></div>`
    + (on ? `<div class="ht-open">${made ? `<p class="ht-sub">${made}に届いた依頼</p>` : ''}${x.note ? `<p class="ht-note">メモ：${esc(typeof taNoteText === 'function' ? taNoteText(x) : x.note)}</p>` : ''}${typeof taAutoCapable === 'function' && taAutoCapable(x.source_key) ? '<p class="ht-sub">🔄 終わりがポータルのデータで分かる依頼です。終わると自動で「済」になります。</p>' : ''}${ok ? `<p class="ht-go"><a href="${x.link}">→ 開いて見る</a></p>` : ''}
      <div class="ht-btns"><button type="button" class="ht-b sub" onclick="htodoSet(${x.id},'doing')"${x.status === 'doing' ? ' disabled' : ''}>進行中</button><button type="button" class="ht-b ht-done" onclick="htodoSet(${x.id},'done')">済</button></div>
      <p class="ht-sub ht-msg" id="htm_${x.id}"></p><p class="ht-sub ht-all"><a href="#report">私への依頼をぜんぶ見る</a></p></div>` : '') + '</div>';
}
function htRender(el) {
  el = el || document.getElementById('home_todo_body'); if (!el) return;
  const t = HTODO.list, nNew = t.filter(x => x.status === 'open').length;
  if (HTODO.setCount) HTODO.setCount(t.length);
  const u = HTODO.undo ? `<p class="ht-sub ht-undo">「${esc(HTODO.undo.x.title.slice(0, 20))}${HTODO.undo.x.title.length > 20 ? '…' : ''}」を済にしました。<a href="javascript:void 0" onclick="htUndo();return false">元にもどす</a></p>` : '';
  const au = typeof taBannerHtml === 'function' ? taBannerHtml(HTODO.auto) : '';
  if (!t.length) { el.innerHTML = au + u + '<p class="ht-sub">ぜんぶ終わりました。おつかれさまでした。</p>'; return; }
  el.innerHTML = au + u + `<p class="ht-sub">${t.length}件${nNew ? `（うち新しい依頼 ${nNew}件）` : ''}</p>` + t.map(htItem).join('')
    + '<p class="ht-sub" style="margin-top:8px">行を押すと中身が開きます。終わったら「済」を押してください（「🔄 自動で済」の依頼は、終わると自動で済になります）。</p>';
}
function htToggle(id) { HTODO.open = HTODO.open === id ? null : id; htRender(); const it = HTODO.open && document.getElementById('hti_' + id); if (it && it.scrollIntoView) it.scrollIntoView({ block: 'nearest' }); }
async function htodoSet(id, st) {
  const x = HTODO.list.find(r => r.id === id); if (!x) return;
  const m = document.getElementById('htm_' + id), bs = document.querySelectorAll('#hti_' + id + ' .ht-b');
  bs.forEach(b => { b.disabled = true; }); if (m) m.textContent = '保存中…';
  try {
    await sb('staff_todo?id=eq.' + id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: st }) });
    if (st === 'done') { HTODO.undo = { x, prev: x.status, idx: HTODO.list.indexOf(x) }; HTODO.list = HTODO.list.filter(r => r.id !== id); HTODO.open = null; } else { x.status = st; HTODO.undo = null; }
    htRender();
    if (st !== 'done') { const m2 = document.getElementById('htm_' + id); if (m2) m2.textContent = '「進行中」にしました'; }
  } catch (e) { bs.forEach(b => { b.disabled = false; }); if (m) m.textContent = e.message; }
}
async function htUndo() {
  const u = HTODO.undo; if (!u) return;
  try {
    await sb('staff_todo?id=eq.' + u.x.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: u.prev }) });
    u.x.status = u.prev; HTODO.list.splice(Math.min(u.idx, HTODO.list.length), 0, u.x); HTODO.undo = null; HTODO.open = u.x.id; htRender();
  } catch (e) { alert(e.message); }
}
async function homeTodo() {
  const el = document.getElementById('home_todo_body'); if (!el) return;
  const btn = document.getElementById('leo_todo_btn');
  const slot = document.querySelector('.leo-todo-slot');
  const isLeoHead = !!(btn && slot);
  const show = on => {
    const s = document.getElementById('home_todo'), j = document.getElementById('ht_jump');
    if (isLeoHead) {
      slot.hidden = false;
      const row = slot.closest && slot.closest('.leo-head-row');
      if (row) row.classList.toggle('has-todo', !!on);
      if (!on) { if (s) s.hidden = true; btn.setAttribute('aria-expanded', 'false'); btn.classList.remove('on'); }
    } else {
      if (s) s.hidden = !on;
    }
    if (j) j.hidden = !on;
  };
  const setCount = n => { const b = document.getElementById('leo_todo_n'); if (!b) return; if (n > 0) { b.textContent = n; b.hidden = false; } else { b.textContent = ''; b.hidden = true; } };
  show(false);
  setCount(0);
  if (DEMO || typeof sb !== 'function') {
    if (isLeoHead) el.innerHTML = '<p class="ht-sub">見本モードでは依頼を表示しません。</p>';
    return;
  }
  try {
    const t0 = await sb(`staff_todo?assignee=eq.${srMe()}&status=neq.done&order=due.asc.nullslast,created_at&select=id,title,link,due,status,office,note,created_at,source_key,assignee`);
    const au = typeof taAuto === 'function' ? await taAuto(t0) : { open: t0, done: [] }; // 終わりがデータで分かる依頼は自動で済（todo_auto.js）
    const t = await srSurveyWaitFilter(au.open);
    const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
    if (!t.length && !au.done.length) { el.innerHTML = isLeoHead ? '<p class="ht-sub">いまの依頼はありません。</p>' : ''; return; }
    show(true);
    setCount(t.length);
    HTODO.auto = au.done; HTODO.list = t; HTODO.open = null; HTODO.undo = null; HTODO.today = today; HTODO.setCount = setCount; HTODO.show = show;
    htRender(el);
  } catch (e) { show(true); el.innerHTML = `<p class="ht-sub">読み込めませんでした（${esc(e.message)}）</p>`; }
}
