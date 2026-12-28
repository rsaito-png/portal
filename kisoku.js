// 就業規則の閲覧（#kisoku）。本文は公開リポジトリに置かず、Supabase の work_rules から取る。
// work_rules は RLS で、ログインした職員（staff_profiles で有効な人）だけが SELECT できる（supabase/work_rules.sql）。
const ksE = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KS_HEAD = /^\s*[（(]([^（）()]{1,40})[）)]\s*$/;
const KS_INLINE = /^\s*[（(]([^（）()]{1,40})[）)]\s*(第\d+条(?:の\d+)?)[\s　]*(.*)$/;
// 本文を「前書き（表題・目次）」と条文ごとに分ける。2行形式（（見出し）+次行の第N条）と1行形式（(見出し)第N条のM 本文）の両方に対応。
function ksParse(body) {
  const lines = String(body || '').replace(/\r/g, '').split('\n');
  const arts = [];
  let pre = [], cur = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const inl = l.match(KS_INLINE);
    if (inl) {
      const num = inl[2].replace(/^第|条$/g, '').replace('条の', 'の');
      cur = { num: inl[2].replace(/^第/, '').replace(/条$/, ''), label: inl[2], title: inl[1].trim(), lines: [inl[2] + (inl[3] ? '　' + inl[3] : '')] };
      arts.push(cur);
      continue;
    }
    const h = l.match(KS_HEAD);
    const next = (lines[i + 1] || '').trim();
    if (h && /^第\d+条(?:の\d+)?/.test(next)) {
      const m = next.match(/^(第\d+条(?:の\d+)?)/);
      const label = m ? m[1] : '';
      cur = { num: label.replace(/^第/, '').replace(/条$/, ''), label, title: h[1].trim(), lines: [] };
      arts.push(cur);
      continue;
    }
    if (cur) cur.lines.push(l); else pre.push(l);
  }
  arts.forEach(a => {
    // 最後の条文の後ろにある「本規則は…より実施する。」は施行日として切り出す
    const idx = a.lines.findIndex(x => /^本規則は.*実施する/.test(x.trim()));
    if (idx >= 0) { a.enact = a.lines.slice(idx).join('\n').trim(); a.lines = a.lines.slice(0, idx); }
    a.text = a.lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  });
  const enact = (arts.find(a => a.enact) || {}).enact || '';
  return { pre: pre.join('\n').trim(), arts, enact };
}
function ksMark(escaped, q) {
  if (!q) return escaped;
  const eq = ksE(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  try { return escaped.replace(new RegExp(eq, 'gi'), m => '<mark>' + m + '</mark>'); } catch (e) { return escaped; }
}
function ksEnsureCss() {
  if (document.getElementById('ks_css')) return;
  const st = document.createElement('style');
  st.id = 'ks_css';
  st.textContent = `.ks-wrap{max-width:860px}
.ks-tools{position:sticky;top:0;z-index:2;background:var(--bg,#fff);padding:6px 0;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.ks-tools input{flex:1 1 180px;min-width:0;font-size:16px;padding:8px;box-sizing:border-box}
.ks-tools button{width:auto!important;margin:0!important;padding:6px 12px!important;font-size:14px!important}
.ks-toc{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 10px}
.ks-toc a{display:inline-block;padding:4px 10px;border:1px solid #c9bda3;border-radius:999px;font-size:14px;text-decoration:none;color:inherit;background:#fff}
.ks-art{border:1px solid #ddd;border-radius:8px;margin:8px 0;background:#fff}
.ks-art>summary{cursor:pointer;padding:10px 12px;font-weight:700;font-size:16px;line-height:1.4}
.ks-art>summary .ks-num{color:#8a5a2b;margin-right:6px}
.ks-body{white-space:pre-wrap;padding:0 12px 12px;font-size:16px;line-height:1.8;word-break:break-word}
.ks-body mark{background:#ffe58a;padding:0 1px}
.ks-note{font-size:13px;color:#555}
.ks-link{margin:8px 0 2px;font-size:14px}`;
  document.head.appendChild(st);
}
let KS_CACHE = null;
async function renderKisoku() {
  ksEnsureCss();
  const back = `<button class="back" onclick="location.hash=typeof portalTopHash==='function'?portalTopHash():''">← 事業所えらびへ</button>`;
  if (typeof DEMO !== 'undefined' && DEMO) return $('view').innerHTML = back + '<h3>📜 就業規則</h3><p>見本モードでは表示しません。本番では、ログインした職員だけが読めます。</p>';
  $('view').innerHTML = back + '<p>読み込み中…</p>';
  let row = KS_CACHE;
  if (!row) {
    try {
      const rows = await sb('work_rules?id=eq.shugyo&select=title,version_label,effective_on,body,updated_at');
      row = (rows || [])[0] || null;
    } catch (e) {
      return $('view').innerHTML = back + `<h3>📜 就業規則</h3><p>就業規則を読み込めませんでした。ログインし直してから、もう一度お試しください。</p>`;
    }
  }
  if (!row) return $('view').innerHTML = back + '<h3>📜 就業規則</h3><p>就業規則は、ログインした職員だけが読めます。</p>';
  KS_CACHE = row;
  const p = ksParse(row.body);
  const toc = p.arts.map(a => `<a href="#kisoku" data-ks-go="ks_a${a.num}">${ksE(a.label || ('第' + a.num + '条'))} ${ksE(a.title)}</a>`).join('');
  const arts = p.arts.map(a => `<details class="ks-art" id="ks_a${ksE(a.num)}" data-ks-text="${ksE((a.num + ' ' + a.title + ' ' + a.text).toLowerCase())}">
      <summary><span class="ks-num">${ksE(a.label || ('第' + a.num + '条'))}</span>${ksE(a.title)}</summary>
      <div class="ks-body">${ksE(a.text)}</div></details>`).join('');
  $('view').innerHTML = back + `<div class="ks-wrap"><h3>📜 就業規則</h3>
    <p class="ks-note">${ksE(row.version_label)}${p.enact ? '　' + ksE(p.enact) : ''}</p>
    <p class="ks-note">🔒 会社の機密文書です。複写したり、社外の方に見せたり、持ち出したりしないでください（第1条）。</p>
    <div class="ks-tools"><input id="ks_q" type="search" placeholder="キーワードで探す（例：有給、休職、賞与）" autocomplete="off">
      <button type="button" id="ks_open">すべて開く</button><button type="button" id="ks_close">すべて閉じる</button></div>
    <p id="ks_hit" class="ks-note" hidden></p>
    <details class="ks-art" id="ks_toc"><summary>目次（${p.arts.length}か条）</summary><div class="ks-toc" style="padding:0 12px 10px">${toc}</div></details>
    <div id="ks_list">${arts}</div>
    <p class="ks-note">条文の読み方や、自分の場合にどうなるかなど、規則・制度の質問は <a href="#banto">🧑‍💼 番頭さん</a> へどうぞ。休み・給料など人事労務の個人的な相談は <a href="#soudan">人事労務の相談所</a> へ。</p>
  </div>`;
  const q = document.getElementById('ks_q'), hit = document.getElementById('ks_hit');
  const list = Array.from(document.querySelectorAll('#ks_list .ks-art'));
  const raw = new Map(list.map(d => [d, d.querySelector('.ks-body').textContent]));
  const apply = () => {
    const v = (q.value || '').trim();
    const vl = v.toLowerCase();
    let n = 0;
    list.forEach(d => {
      const ok = !vl || (d.getAttribute('data-ks-text') || '').includes(vl);
      d.hidden = !ok;
      if (ok && vl) { n++; d.open = true; }
      if (!vl) d.open = false;
      d.querySelector('.ks-body').innerHTML = ksMark(ksE(raw.get(d)), ok ? v : '');
      const sm = d.querySelector('summary');
      sm.innerHTML = ksMark(ksE(sm.textContent), ok ? v : '');
    });
    hit.hidden = !vl;
    hit.textContent = vl ? (n ? `「${v}」を含む条文が ${n} か条あります。` : `「${v}」を含む条文は見つかりませんでした。`) : '';
  };
  q.addEventListener('input', apply);
  document.getElementById('ks_open').onclick = () => list.forEach(d => { if (!d.hidden) d.open = true; });
  document.getElementById('ks_close').onclick = () => list.forEach(d => { d.open = false; });
  document.querySelectorAll('[data-ks-go]').forEach(a => a.onclick = ev => {
    ev.preventDefault();
    const d = document.getElementById(a.getAttribute('data-ks-go'));
    if (!d) return;
    d.hidden = false; d.open = true;
    d.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}
