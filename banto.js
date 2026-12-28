// 番頭さん：職員の報連相・雑談を受け、AI（Edge Function banto、xAI）がその場で回答 or 会長へ取り次ぐ。
// データ: banto_msg（supabase/banto.sql・banto_chat.sql）。職員は自分の分だけ、会長は雑談以外（RLS）。
const bnE = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bnT = d => new Date(d).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const bnSt = r => ({ pending: '⏳ 番頭さんが考え中', answered: '✅ 回答ずみ', escalated: '📨 会長に取り次ぎ中', chair_replied: '👑 会長から返事あり', error: '⚠️ エラー' }[r.status] || r.status);
const BN_KINDS = ['報告', '連絡', '相談', '雑談'];
const BN_CHIPS = [
  { kind: '雑談', text: '今日つかれた' },
  { kind: '相談', text: 'この書き方わからん' },
  { kind: '相談', text: 'ポータルの使い方' }
];
function bnStaffName() {
  const n = (typeof MY_FULL_NAME === 'string' ? MY_FULL_NAME : '').trim();
  if (n && !n.includes('@')) return n;
  return '';
}
function bnCard(r, chair) {
  return `<div class="card" style="margin:8px 0;padding:10px" data-bn-id="${r.id}">
    <div style="font-size:12px;color:#666">${bnT(r.created_at)}　【${bnE(r.kind)}】${chair ? '　' + bnE(r.name || '') : ''}　${bnSt(r)}${r.ai_category ? '　<small>' + bnE(r.ai_category) + '</small>' : ''}</div>
    <div style="white-space:pre-wrap;margin:6px 0">${bnE(r.body)}</div>
    ${r.ai_answer ? `<div style="white-space:pre-wrap;background:#f6f1e6;padding:8px;border-radius:6px">🧑‍💼 番頭さん<br>${bnE(r.ai_answer)}</div>` : (r.status === 'pending' ? '<div class="note">⏳ 番頭さんが考え中です…</div>' : '')}
    ${chair && r.ai_summary ? `<div style="font-size:14px;margin-top:6px">📝 要約：${bnE(r.ai_summary)}<br>💡 番頭の意見：${bnE(r.ai_opinion || '')}</div>` : ''}
    ${r.chair_reply ? `<div style="white-space:pre-wrap;background:#fff7d6;padding:8px;border-radius:6px;margin-top:6px">👑 会長より（${bnT(r.chair_replied_at)}）<br>${bnE(r.chair_reply)}</div>` : ''}
    ${chair && r.status === 'escalated' ? `<textarea id="bn_r${r.id}" rows="4" style="display:block;width:100%;box-sizing:border-box;font-size:16px;resize:vertical;margin:6px 0" placeholder="職員への返事"></textarea><button onclick="bnReply(${r.id})">返事を送る</button>` : ''}</div>`;
}
function bnUnread(r) {
  if (r.staff_seen) return false;
  if (r.status === 'pending' || r.status === 'error') return false;
  return !!(r.ai_answer || r.chair_reply);
}
async function bnMarkSeen(ids) {
  if (typeof DEMO !== 'undefined' && DEMO) return;
  const list = (ids || []).filter(Boolean);
  if (!list.length || typeof sb !== 'function') return;
  try { await Promise.all(list.map(id => sb('banto_msg?id=eq.' + id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ staff_seen: true }) }))); } catch (e) { }
}
async function renderBanto() {
  const back = `<button class="back" onclick="location.hash=typeof portalTopHash==='function'?portalTopHash():''">← 事業所えらびへ</button>`;
  if (typeof DEMO !== 'undefined' && DEMO) return $('view').innerHTML = back + '<h3>番頭さん</h3><p>見本モードでは表示しません。本番では、打刻の下からもひとこと送れます。</p>';
  $('view').innerHTML = '<p>読み込み中…</p>';
  const me = (typeof myUid === 'function' && myUid()) || '';
  let rows = [];
  try { rows = await sb('banto_msg?select=*&user_id=eq.' + encodeURIComponent(me) + '&order=created_at.desc&limit=50'); } catch (e) { }
  $('view').innerHTML = back + `<h3>🧑‍💼 番頭さん</h3>
    <p style="font-size:13px">報告・連絡・相談でも、ちょっとした雑談でもどうぞ。番頭さんがすぐにお返事します。会長の判断が要る仕事だけ、会長に取り次ぎます。休み・給料・働き方など人事労務の個人的な相談は<a href="#soudan">人事労務の相談所</a>へ。</p>
    <div class="card"><div>種別：<select id="bn_k" style="width:auto">${BN_KINDS.map(k => `<option${k === '相談' ? ' selected' : ''}>${k}</option>`).join('')}</select></div>
    <input id="bn_n" placeholder="名前" style="margin:6px 0;width:100%">
    <div class="bn-chips" id="bn_chips"></div>
    <textarea id="bn_b" rows="6" maxlength="4000" style="display:block;width:100%;box-sizing:border-box;font-size:16px;resize:vertical;margin:6px 0" placeholder="書いて送ってください"></textarea><button id="bn_go" onclick="bnSend()">番頭さんに送る</button>
    <div id="bn_wait" class="note" hidden>⏳ 番頭さんが考え中です…</div></div>
    <h4>自分のやり取り</h4><div id="bn_list">${rows.map(r => bnCard(r)).join('') || '<p>まだありません。</p>'}</div>`;
  const nm = $('bn_n'); if (nm) nm.value = bnStaffName();
  bnFillChips('bn_chips', 'bn_b', 'bn_k');
  const unseen = (rows || []).filter(bnUnread).map(r => r.id);
  if (unseen.length) bnMarkSeen(unseen);
  if (typeof taBantoOpened === 'function') taBantoOpened(); // 番頭さんの案内の依頼は、この画面を開いたら自動で済（todo_auto.js）
  if ((rows || []).some(r => r.status === 'pending')) bnWatchPending(rows.filter(r => r.status === 'pending').map(r => r.id), 'page');
}
function bnFillChips(boxId, taId, kindId) {
  const box = $(boxId); if (!box) return;
  box.innerHTML = BN_CHIPS.map(c => `<button type="button" class="bn-chip" data-kind="${bnE(c.kind)}" data-text="${bnE(c.text)}">${bnE(c.text)}</button>`).join('');
  box.querySelectorAll('button').forEach(btn => btn.onclick = () => {
    const ta = $(taId), k = $(kindId);
    if (ta) ta.value = btn.getAttribute('data-text') || '';
    if (k) k.value = btn.getAttribute('data-kind') || '雑談';
    if (ta) ta.focus();
  });
}
async function bnSend() {
  const b = $('bn_b').value.trim(); if (!b) return alert('中身を書いてください');
  $('bn_go').disabled = true;
  const wait = $('bn_wait'); if (wait) wait.hidden = false;
  try {
    const row = await bnPost($('bn_k').value, b);
    if (row && row.id) await bnWaitAnswer(row.id, wait);
    renderBanto();
  } catch (e) { alert('送れませんでした: ' + e.message); $('bn_go').disabled = false; if (wait) wait.hidden = true; }
}
async function bnPost(kind, body) {
  const k = BN_KINDS.includes(kind) ? kind : '相談';
  const name = bnStaffName() || null;
  const rows = await sb('banto_msg', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ kind: k, body, name }) });
  return Array.isArray(rows) ? rows[0] : rows;
}
async function bnWaitAnswer(id, outEl) {
  if (!id) return null;
  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, i === 0 ? 800 : 1000));
    try {
      const rows = await sb('banto_msg?id=eq.' + id + '&select=*');
      const row = (rows || [])[0];
      if (!row) continue;
      if (row.status !== 'pending') {
        if (outEl) outEl.innerHTML = row.ai_answer
          ? `<div class="bn-qans">🧑‍💼 番頭さん<br>${bnE(row.ai_answer)}</div>`
          : `<div class="note">${bnE(bnSt(row))}</div>`;
        if (row.ai_answer || row.chair_reply) await bnMarkSeen([row.id]);
        if (typeof bnStaffBadge === 'function') bnStaffBadge();
        return row;
      }
      if (outEl) { outEl.hidden = false; outEl.textContent = '⏳ 番頭さんが考え中です…'; }
    } catch (e) { }
  }
  if (outEl) outEl.textContent = '返事に少し時間がかかっています。番頭さんの画面で確認できます。';
  return null;
}
function bnWatchPending(ids, where) {
  if (!ids || !ids.length) return;
  setTimeout(async () => {
    if (where === 'page' && location.hash !== '#banto') return;
    try {
      const rows = await sb('banto_msg?id=in.(' + ids.join(',') + ')&select=*');
      if ((rows || []).some(r => r.status !== 'pending')) {
        if (where === 'page' && location.hash === '#banto') renderBanto();
      } else if (location.hash === '#banto') bnWatchPending(ids, where);
    } catch (e) { }
  }, 1000);
}
async function bnReply(id) {
  const t = $('bn_r' + id).value.trim(); if (!t) return;
  try { await sb('banto_msg?id=eq.' + id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ chair_reply: t, chair_replied_at: new Date().toISOString(), status: 'chair_replied', chair_seen: true }) }); bnChair(); } catch (e) { alert('送れませんでした: ' + e.message); }
}
// 打刻のすぐ下の短い投稿欄（総合トップとレオホーム）
function bnQuickHtml() {
  const demo = typeof DEMO !== 'undefined' && DEMO;
  return `<div class="card bn-quick" id="bn_quick">
    <div class="bn-qh">🧑‍💼 番頭さんと一服</div>
    <p class="note">仕事の相談でも、雑談でもどうぞ。</p>
    <p class="note bn-private">🔒 ここでの会話は誰にも読まれません（会長やほかの職員にも見られません）。</p>
    <div class="bn-chips" id="bn_qchips"></div>
    <select id="bn_qk" hidden><option>雑談</option><option>相談</option><option>報告</option><option>連絡</option></select>
    <textarea id="bn_qb" rows="2" maxlength="4000" placeholder="ひとこと書いて送ってください"></textarea>
    <button type="button" class="bn-qgo" id="bn_qgo">送る</button>
    <div id="bn_qout" class="bn-qout"${demo ? '' : ' hidden'}>${demo ? '見本モードでは送れません。本番ではここに返事が出ます。' : ''}</div>
    <p class="note"><a href="#banto">やり取りの一覧はこちら</a></p>
  </div>`;
}
function bnEnsureCss() {
  if (document.getElementById('bn_css')) return;
  const st = document.createElement('style');
  st.id = 'bn_css';
  st.textContent = `.bn-quick{margin:8px 0 12px;padding:12px 14px}
.bn-quick .bn-qh{font-weight:700;margin:0 0 4px;font-size:17px}
.bn-quick .bn-chips,.bn-chips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}
.bn-chip{width:auto!important;margin:0!important;padding:6px 12px!important;font-size:14px!important;line-height:1.3;background:#fff;color:inherit;border:1px solid #c9bda3;border-radius:999px;box-shadow:none}
.bn-quick textarea{display:block;width:100%;box-sizing:border-box;font-size:16px;margin:6px 0;min-height:58px;resize:vertical}
.bn-qgo{width:auto!important;padding:8px 18px!important;font-size:16px!important}
.bn-qout{margin-top:8px;white-space:pre-wrap}
.bn-qans{background:#f6f1e6;padding:8px;border-radius:6px}
.bn-quick .bn-private{margin:2px 0 6px;font-size:13px;color:#2f7350;font-weight:700}`;
  document.head.appendChild(st);
}
async function bnQuickBind() {
  bnEnsureCss();
  const box = document.getElementById('bn_quick'); if (!box) return;
  const k = $('bn_qk'); if (k) k.value = '雑談';
  bnFillChips('bn_qchips', 'bn_qb', 'bn_qk');
  const go = $('bn_qgo'), out = $('bn_qout');
  if (go) go.onclick = bnQuickSend;
  if (typeof DEMO !== 'undefined' && DEMO) return;
  // まだ見ていない返事があれば、欄の中に出す（レオへ直行する人にも届くように）
  try {
    const me = (typeof myUid === 'function' && myUid()) || '';
    if (!me) return;
    const rows = await sb('banto_msg?select=*&user_id=eq.' + encodeURIComponent(me) + '&order=created_at.desc&limit=10');
    const unseen = (rows || []).filter(bnUnread);
    if (unseen[0] && out && !out.dataset.fresh) {
      const r = unseen[0];
      out.hidden = false;
      out.innerHTML = `<div class="bn-qans">🧑‍💼 番頭さんより（${bnT(r.created_at)}）<br>${bnE(r.ai_answer || '')}${r.chair_reply ? '<br><br>👑 会長より<br>' + bnE(r.chair_reply) : ''}</div>`;
      await bnMarkSeen(unseen.map(x => x.id));
      if (typeof bnStaffBadge === 'function') bnStaffBadge();
    }
  } catch (e) { }
}
async function bnQuickSend() {
  const go = $('bn_qgo'), out = $('bn_qout'), ta = $('bn_qb');
  if (typeof DEMO !== 'undefined' && DEMO) { if (out) { out.hidden = false; out.textContent = '見本モードでは送れません。'; } return; }
  const b = (ta && ta.value || '').trim(); if (!b) return alert('中身を書いてください');
  if (go) go.disabled = true;
  if (out) { out.hidden = false; out.dataset.fresh = '1'; out.textContent = '⏳ 番頭さんが考え中です…'; }
  try {
    const row = await bnPost(($('bn_qk') && $('bn_qk').value) || '雑談', b);
    if (ta) ta.value = '';
    const ans = row && row.id ? await bnWaitAnswer(row.id, out) : null;
    if (!ans && out) out.textContent = '送りました。返事は少し待つか、番頭さんの画面で確認できます。';
  } catch (e) { if (out) { out.hidden = false; out.textContent = '送れませんでした: ' + e.message; } }
  finally { if (go) go.disabled = false; if (out) delete out.dataset.fresh; }
}
// 会長ページの「番頭さんからの取り次ぎ」と全件（雑談の本文は出さない。件数だけ）
async function bnChair() {
  const el = document.getElementById('bn_chair'); if (!el) return;
  try {
    const rows = await sb('banto_msg?select=*&order=created_at.desc&limit=200');
    const work = (rows || []).filter(r => !r.is_chat);
    const esc = work.filter(r => r.status === 'escalated');
    let statsHtml = '';
    try {
      const st = await sb('rpc/banto_chat_stats', { method: 'POST', body: '{}' });
      const list = Array.isArray(st) ? st : [];
      if (list.length) {
        const byYm = {};
        list.forEach(r => { (byYm[r.ym] = byYm[r.ym] || []).push(r); });
        statsHtml = `<div class="card"><p>雑談の件数（中身は表示しません）</p>`
          + Object.keys(byYm).sort().reverse().map(ym => `<p style="margin:6px 0 2px"><b>${bnE(ym)}</b></p>`
            + byYm[ym].map(r => `<div>${bnE(r.name)}　${r.n}件</div>`).join('')).join('')
          + `</div>`;
      } else {
        statsHtml = '<div class="card"><p>雑談の件数は、まだありません。</p></div>';
      }
    } catch (e) { statsHtml = ''; }
    el.innerHTML = (esc.length ? esc.map(r => bnCard(r, true)).join('') : '<div class="card"><p>いま取り次ぎはありません。</p></div>')
      + `<h4 style="margin-top:12px">雑談の利用</h4>${statsHtml}`
      + `<details style="margin-top:8px"><summary>仕事の報連相の全件（${work.length}件）</summary>${work.map(r => bnCard(r, true)).join('') || '<p>まだありません。</p>'}</details>`;
    const h = document.getElementById('bn_chair_h'); if (h) h.textContent = `🧑‍💼 番頭さんからの取り次ぎ${esc.length ? `（${esc.length}件）` : ''}`;
  } catch (e) { el.innerHTML = `<p>${bnE(e.message)}</p>`; }
}
// トップの会長タイルに取り次ぎ件数バッジ
async function bnBadge() {
  if ((typeof DEMO !== 'undefined' && DEMO) || !(await chairCheck())) return;
  try { const n = (await sb('banto_msg?select=id&status=eq.escalated')).length; const t = document.getElementById('chair_tile'); if (t && n && !document.getElementById('bn_bd')) t.insertAdjacentHTML('afterbegin', `<span id="bn_bd" class="badge">取り次ぎ ${n}</span>`); } catch (e) { }
}
// 職員向け：番頭タイルに未読の返事の印
async function bnStaffBadge() {
  if (typeof DEMO !== 'undefined' && DEMO) return;
  const a = document.querySelector('a[href="#banto"]'); if (!a) return;
  try {
    const me = (typeof myUid === 'function' && myUid()) || '';
    if (!me) return;
    const rows = await sb('banto_msg?select=id,status,staff_seen,ai_answer,chair_reply&user_id=eq.' + encodeURIComponent(me) + '&staff_seen=eq.false&order=created_at.desc&limit=30');
    const n = (rows || []).filter(bnUnread).length;
    let b = a.querySelector('.badge');
    if (!n) { if (b) b.remove(); return; }
    if (!b) { a.insertAdjacentHTML('afterbegin', '<span class="badge"></span>'); b = a.querySelector('.badge'); }
    b.textContent = '返事 ' + n;
  } catch (e) { }
}
