// 番頭さん：星心会の就業規則・マニュアル・ポータル操作・福祉制度・福祉やメンタルヘルスの質問窓口（雑談はしない）。AI（Edge Function banto、xAI）がその場で回答する。会長へは取り次がない。
// データ: banto_msg（supabase/banto.sql・banto_chat.sql）。職員は自分の分だけ。すべて非公開あつかいで、会長にも本文は見えない（RLS）。
const bnE = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bnT = d => new Date(d).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const bnSt = r => ({ pending: '⏳ 番頭さんが考え中', answered: '✅ 回答ずみ', escalated: '📨 会長に取り次ぎ中', chair_replied: '👑 会長から返事あり', error: '⚠️ エラー' }[r.status] || r.status);
const BN_TITLE = '番頭さん（規則・操作・福祉・メンタルヘルスの質問）';
const BN_DESC = '星心会の就業規則・マニュアル・ポータルの使い方、福祉制度、福祉やメンタルヘルスの質問に、番頭さんがその場でお答えします。';
const BN_PRIVATE = '🔒 ここでのやり取りは誰にも読まれません（会長やほかの職員にも見られません）。';
const bnLinks = () => `<p class="note bn-links">📜 <a href="#kisoku">就業規則を読む</a>　🍵 休み・給料など人事労務の個人的な相談は<a href="#soudan">人事労務の相談所</a>へ</p>`;
function bnStaffName() {
  const n = (typeof MY_FULL_NAME === 'string' ? MY_FULL_NAME : '').trim();
  if (n && !n.includes('@')) return n;
  return '';
}
function bnCard(r, chair) {
  return `<div class="card" style="margin:8px 0;padding:10px" data-bn-id="${r.id}">
    <div style="font-size:12px;color:#666">${bnT(r.created_at)}　${chair ? '　' + bnE(r.name || '') : ''}　${bnSt(r)}${r.ai_category && r.ai_category !== '雑談' ? '　<small>' + bnE(r.ai_category) + '</small>' : ''}</div>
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
  if (typeof DEMO !== 'undefined' && DEMO) return $('view').innerHTML = back + '<h3>番頭さん</h3><p>見本モードでは表示しません。本番では、トップの番頭さんの欄からも質問できます。</p>';
  $('view').innerHTML = '<p>読み込み中…</p>';
  const me = (typeof myUid === 'function' && myUid()) || '';
  let rows = [];
  try { rows = await sb('banto_msg?select=*&user_id=eq.' + encodeURIComponent(me) + '&order=created_at.desc&limit=50'); } catch (e) { }
  $('view').innerHTML = back + `<h3>🧑‍💼 ${BN_TITLE}</h3>
    <p style="font-size:13px">${BN_DESC}</p>
    <p class="note bn-private" style="font-size:13px;color:#2f7350;font-weight:700">${BN_PRIVATE}</p>
    ${bnLinks()}
    <div class="card">
    <textarea id="bn_b" rows="6" maxlength="4000" style="display:block;width:100%;box-sizing:border-box;font-size:16px;resize:vertical;margin:6px 0" placeholder="規則・マニュアル・ポータル操作・福祉制度・メンタルヘルスの質問をどうぞ"></textarea><button id="bn_go" onclick="bnSend()">番頭さんに送る</button>
    <div id="bn_wait" class="note" hidden>⏳ 番頭さんが考え中です…</div></div>
    <h4>自分のやり取り</h4><div id="bn_list">${rows.map(r => bnCard(r)).join('') || '<p>まだありません。</p>'}</div>`;
  const unseen = (rows || []).filter(bnUnread).map(r => r.id);
  if (unseen.length) bnMarkSeen(unseen);
  if (typeof taBantoOpened === 'function') taBantoOpened(); // 番頭さんの案内の依頼は、この画面を開いたら自動で済（todo_auto.js）
  if ((rows || []).some(r => r.status === 'pending')) bnWatchPending(rows.filter(r => r.status === 'pending').map(r => r.id), 'page');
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
  const k = '雑談'; // 保存上の種別は従来どおり（非公開あつかい＝会長には本文が見えない）。2026-12-29 会長「とりつがなくてもいい」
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
// 番頭さんの短い質問欄（総合トップの折りたたみの中とレオホームの一番下）
function bnQuickHtml(opts) {
  const demo = typeof DEMO !== 'undefined' && DEMO;
  const pt = !!(opts && opts.pt);
  const title = pt ? `${BN_TITLE}<em class="pt" style="display:block;font-size:.78em;font-weight:500;color:#6f655a;font-style:normal;margin-top:2px">Chat com o Banto (dúvidas)</em>` : BN_TITLE;
  const desc = pt ? `${BN_DESC}<br><span style="font-size:.9em">Tire dúvidas sobre regras, sistema, benefícios e trabalho.</span>` : BN_DESC;
  const priv = pt ? `${BN_PRIVATE}<br><span style="font-size:.9em">Conversa privada: ninguém (nem a chefia) pode ler.</span>` : BN_PRIVATE;
  const ph = pt ? '規則・マニュアル・操作・福祉などの質問をどうぞ / Digite sua dúvida' : '規則・マニュアル・ポータル操作・福祉制度・メンタルヘルスの質問をどうぞ';
  const sendTxt = pt ? '送る / Enviar' : '送る';
  const listTxt = pt ? 'やり取りの一覧はこちら / Ver histórico' : 'やり取りの一覧はこちら';
  return `<div class="card bn-quick" id="bn_quick">
    <div class="bn-qh">🧑‍💼 ${title}</div>
    <p class="note">${desc}</p>
    <p class="note bn-private">${priv}</p>
    <textarea id="bn_qb" rows="2" maxlength="4000" placeholder="${ph}"></textarea>
    <button type="button" class="bn-qgo" id="bn_qgo">${sendTxt}</button>
    <div id="bn_qout" class="bn-qout"${demo ? '' : ' hidden'}>${demo ? '見本モードでは送れません。本番ではここに返事が出ます。' : ''}</div>
    ${bnLinks()}
    <p class="note"><a href="#banto">${listTxt}</a></p>
  </div>`;
}
function bnEnsureCss() {
  if (document.getElementById('bn_css')) return;
  const st = document.createElement('style');
  st.id = 'bn_css';
  st.textContent = `.bn-quick{margin:8px 0 12px;padding:12px 14px}
.bn-quick .bn-qh{font-weight:700;margin:0 0 4px;font-size:17px}
.bn-quick textarea{display:block;width:100%;box-sizing:border-box;font-size:16px;margin:6px 0;min-height:58px;resize:vertical}
.bn-qgo{width:auto!important;padding:8px 18px!important;font-size:16px!important}
.bn-qout{margin-top:8px;white-space:pre-wrap}
.bn-qans{background:#f6f1e6;padding:8px;border-radius:6px}
.bn-quick .bn-private{margin:2px 0 6px;font-size:13px;color:#2f7350;font-weight:700}
.bn-links{margin:6px 0}`;
  document.head.appendChild(st);
}
async function bnQuickBind() {
  bnEnsureCss();
  const box = document.getElementById('bn_quick'); if (!box) return;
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
    const row = await bnPost('雑談', b);
    if (ta) ta.value = '';
    const ans = row && row.id ? await bnWaitAnswer(row.id, out) : null;
    if (!ans && out) out.textContent = '送りました。返事は少し待つか、番頭さんの画面で確認できます。';
  } catch (e) { if (out) { out.hidden = false; out.textContent = '送れませんでした: ' + e.message; } }
  finally { if (go) go.disabled = false; if (out) delete out.dataset.fresh; }
}
// 会長ページの「番頭さんからの取り次ぎ」と全件（非公開のやり取りの本文は出さない。件数だけ）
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
        statsHtml = `<div class="card"><p>番頭さんへの質問の件数（中身は表示しません）</p>`
          + Object.keys(byYm).sort().reverse().map(ym => `<p style="margin:6px 0 2px"><b>${bnE(ym)}</b></p>`
            + byYm[ym].map(r => `<div>${bnE(r.name)}　${r.n}件</div>`).join('')).join('')
          + `</div>`;
      } else {
        statsHtml = '<div class="card"><p>番頭さんへの質問は、まだありません。</p></div>';
      }
    } catch (e) { statsHtml = ''; }
    el.innerHTML = (esc.length ? esc.map(r => bnCard(r, true)).join('') : '<div class="card"><p>いま取り次ぎはありません。</p></div>')
      + `<h4 style="margin-top:12px">番頭さんの利用</h4>${statsHtml}`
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
