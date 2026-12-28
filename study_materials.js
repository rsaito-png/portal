// 自主研修資料（福祉・メンタルヘルス）：study_materials.json を読み、#study に表示する。個人情報は扱わない。
// 既読は localStorage の study_read_v1 に記事 id の配列で保存する（この端末だけ）。
const stE = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ST = { data: null, cat: '', q: '', open: {} };
const ST_KEY = 'study_read_v1';
function stReadSet() { try { const a = JSON.parse(localStorage.getItem(ST_KEY) || '[]'); return new Set(Array.isArray(a) ? a : []); } catch (e) { return new Set(); } }
function stSaveRead(set) { try { localStorage.setItem(ST_KEY, JSON.stringify([...set])); } catch (e) { } }
function stCss() {
  if (document.getElementById('st_css')) return;
  const s = document.createElement('style'); s.id = 'st_css';
  s.textContent = `
.st-wrap{max-width:760px;margin:0 auto}
.st-wrap h3{margin:10px 0 4px}
.st-lead{margin:0 0 10px;line-height:1.6}
.st-prog{display:flex;align-items:center;gap:10px;margin:8px 0 12px;font-weight:bold}
.st-bar{flex:1;height:10px;border-radius:6px;background:rgba(0,0,0,.08);overflow:hidden}
.st-bar>i{display:block;height:100%;background:var(--primary,#E8833A);transition:width .2s}
.st-cats{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}
html body.ui-app main .st-wrap .st-cats button{width:auto;margin:0;padding:6px 12px;min-height:40px;border-radius:999px;font-size:15px;background:#fff!important;color:var(--text,#333)!important;border:1px solid var(--line,#bbb)!important}
html body.ui-app main .st-wrap .st-cats button.on{background:var(--primary,#E8833A)!important;color:#fff!important;border-color:var(--primary,#E8833A)!important}
.st-q{display:block;width:100%;box-sizing:border-box;font-size:16px;padding:10px;margin:6px 0 12px;border:1px solid var(--line,#bbb);border-radius:8px}
.st-card{margin:0 0 10px;padding:0!important;overflow:hidden}
.st-card.done{border-left:6px solid #3a9d5d!important}
.st-card>details>summary{list-style:none;cursor:pointer;padding:12px 14px;display:block}
.st-card>details>summary::-webkit-details-marker{display:none}
.st-meta{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:13px;color:var(--text-sub,#777);margin-bottom:4px}
.st-tag{display:inline-block;padding:1px 8px;border-radius:999px;background:rgba(232,131,58,.14);color:var(--text,#333);font-size:12px}
.st-done{color:#2e7d4f;font-weight:bold}
.st-title{font-size:17px;font-weight:bold;line-height:1.45;overflow-wrap:anywhere}
.st-sum{margin:4px 0 0;font-size:14px;line-height:1.6;color:var(--text-sub,#666)}
.st-more{font-size:13px;color:var(--primary,#E8833A);margin-top:4px}
.st-body{padding:4px 14px 14px;border-top:1px solid var(--line,#eee);line-height:1.7}
.st-body h4{margin:12px 0 4px;font-size:15px}
.st-body ul{margin:0;padding-left:1.3em}
.st-body li{margin:4px 0}
.st-ex{border:1px solid var(--line,#e3e3e3);border-radius:8px;padding:8px 10px;margin:6px 0}
.st-ex .st-scene{font-weight:bold;font-size:14px;margin-bottom:4px}
.st-ng,.st-ok{margin:2px 0;font-size:15px}
.st-ng b{color:#b23b3b}.st-ok b{color:#2e7d4f}
.st-chk li{list-style:none;margin-left:-1.1em}
.st-note{margin:10px 0 0;padding:8px 10px;border-radius:8px;background:rgba(0,0,0,.04);font-size:13px;line-height:1.6}
.st-wrap .st-read{width:100%;margin:12px 0 0;padding:10px;font-size:16px}
.st-wrap .st-read.on{background:#fff!important;color:#2e7d4f!important;border:1px solid #3a9d5d!important}
.st-empty{padding:16px;text-align:center}
.st-books{margin:10px 0 14px;padding:12px 14px!important}
.st-books h4{margin:0 0 8px;font-size:15px}
.st-book{display:block;padding:8px 10px;border:1px solid var(--line,#e3e3e3);border-radius:8px;text-decoration:none;color:inherit;margin-top:6px;background:#fff}
.st-book:hover{border-color:var(--primary,#E8833A)}
.st-book-t{font-weight:bold;font-size:15px;line-height:1.45;color:var(--primary,#c25e18);overflow-wrap:anywhere}
.st-books-n{font-weight:normal;font-size:13px;color:var(--text-sub,#777);margin-left:6px}
.st-book-a,.st-book-d{overflow-wrap:anywhere}
@media (max-width:480px){
.st-books{padding:10px 10px!important}
.st-book{padding:8px 9px}
.st-book-t{font-size:15px}
}
.st-book-a{font-size:12px;color:var(--text-sub,#777);margin-top:2px}
.st-book-d{font-size:13px;line-height:1.5;margin:4px 0 0;color:var(--text,#333)}

`;
  document.head.appendChild(s);
}
function stText(a) {
  return [a.title, a.category, a.summary, ...(a.points || []), ...(a.checklist || []), ...(a.examples || []).flatMap(e => [e.scene, e.ng, e.ok])].join(' ').toLowerCase();
}
function stFiltered() {
  const words = ST.q.trim().toLowerCase().split(/[\s\u3000]+/).filter(Boolean);
  return (ST.data.articles || []).filter(a => (!ST.cat || a.category === ST.cat) && words.every(w => stText(a).includes(w)));
}
function stCard(a, read) {
  const done = read.has(a.id);
  const ex = (a.examples || []).map(e => `<div class="st-ex"><div class="st-scene">${stE(e.scene)}</div><p class="st-ng"><b>NG</b>　${stE(e.ng)}</p><p class="st-ok"><b>OK</b>　${stE(e.ok)}</p></div>`).join('');
  return `<div class="card st-card${done ? ' done' : ''}" id="st_c_${stE(a.id)}">
    <details data-id="${stE(a.id)}"${ST.open[a.id] ? ' open' : ''}>
      <summary>
        <div class="st-meta"><span class="st-tag">${stE(a.category)}</span><span>約${stE(a.readMinutes || 3)}分</span>${done ? '<span class="st-done">✓ 読了</span>' : ''}</div>
        <div class="st-title">${stE(a.title)}</div>
        <p class="st-sum">${stE(a.summary)}</p>
        <div class="st-more">${ST.open[a.id] ? '閉じる ▲' : '読む ▼'}</div>
      </summary>
      <div class="st-body">
        <h4>要点</h4><ul>${(a.points || []).map(p => `<li>${stE(p)}</li>`).join('')}</ul>
        ${ex ? `<h4>現場での声かけ例</h4>${ex}` : ''}
        <h4>今日からできるチェック</h4><ul class="st-chk">${(a.checklist || []).map(c => `<li>☐ ${stE(c)}</li>`).join('')}</ul>
        ${a.note ? `<p class="st-note">※ ${stE(a.note)}</p>` : ''}
        <button type="button" class="st-read${done ? ' on' : ''}" data-read="${stE(a.id)}">${done ? '✓ 読んだ（押すと未読に戻す）' : '読んだ'}</button>
      </div>
    </details>
  </div>`;
}
function stProgress() {
  const all = ST.data.articles || [], read = stReadSet();
  const n = all.filter(a => read.has(a.id)).length;
  const el = document.getElementById('st_prog');
  if (el) el.innerHTML = `<span>${all.length}本中 ${n}本 読了</span><span class="st-bar" aria-hidden="true"><i style="width:${all.length ? Math.round(n / all.length * 100) : 0}%"></i></span>`;
}
function stList() {
  const box = document.getElementById('st_list'); if (!box) return;
  box.querySelectorAll('details[data-id]').forEach(d => { ST.open[d.dataset.id] = d.open; });
  const read = stReadSet(), list = stFiltered();
  box.innerHTML = list.length ? list.map(a => stCard(a, read)).join('') : '<p class="st-empty">あてはまる資料が見つかりませんでした。</p>';
  box.querySelectorAll('details[data-id]').forEach(d => d.addEventListener('toggle', () => {
    ST.open[d.dataset.id] = d.open;
    const m = d.querySelector('.st-more'); if (m) m.textContent = d.open ? '閉じる ▲' : '読む ▼';
  }));
  box.querySelectorAll('button[data-read]').forEach(b => b.addEventListener('click', () => {
    const set = stReadSet(), id = b.dataset.read;
    if (set.has(id)) set.delete(id); else set.add(id);
    stSaveRead(set); stProgress(); stList();
  }));
  document.querySelectorAll('.st-cats button').forEach(b => b.classList.toggle('on', (b.dataset.cat || '') === ST.cat));
}
async function renderStudy() {
  const back = `<button class="back" onclick="location.hash=''">← 事業所えらびへ</button>`;
  stCss();
  if (!ST.data) {
    $('view').innerHTML = back + '<p>読み込み中…</p>';
    try {
      const r = await fetch('study_materials.json?v=20261229study3', { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      ST.data = await r.json();
    } catch (e) {
      $('view').innerHTML = back + '<h3>📚 自主研修資料</h3><p>資料を読み込めませんでした。通信を確かめて、もう一度お試しください。</p>';
      return;
    }
  }
  if ((location.hash.slice(1).split('/')[0]) !== 'study') return;
  const books = (ST.data.books || []);
  const booksHtml = books.length ? `<div class="card st-books"><h4>📖 星心会・会長の著書（Kindle）<span class="st-books-n">全${books.length}冊</span></h4>${books.map(b => `<a class="st-book" href="${stE(b.url)}" target="_blank" rel="noopener noreferrer"><div class="st-book-t">『${stE(b.title)}』 ↗</div>${b.authors ? `<div class="st-book-a">著：${stE(b.authors)}（Amazon Kindle）</div>` : ''}${b.description ? `<p class="st-book-d">${stE(b.description)}</p>` : ''}</a>`).join('')}</div>` : '';
  const cats = ['', ...(ST.data.categories || [...new Set((ST.data.articles || []).map(a => a.category))])];
  $('view').innerHTML = back + `<div class="st-wrap">
    <h3>📚 自主研修資料</h3>
    <p class="st-lead note">福祉やメンタルヘルスの基礎を3分で振り返れるミニ資料です。すきま時間にどうぞ。</p>
    ${booksHtml}
    <div class="st-prog" id="st_prog"></div>
    <div class="st-cats">${cats.map(c => `<button type="button" class="btn-ghost" data-cat="${stE(c)}">${c ? stE(c) : 'すべて'}</button>`).join('')}</div>
    <input type="search" class="st-q" id="st_q" placeholder="キーワードで探す（例：パニック、記録）" value="${stE(ST.q)}" aria-label="資料をキーワードで探す">
    <div id="st_list"></div>
  </div>`;
  document.querySelectorAll('.st-cats button').forEach(b => b.addEventListener('click', () => { ST.cat = b.dataset.cat || ''; stList(); }));
  const q = document.getElementById('st_q');
  q.addEventListener('input', () => { ST.q = q.value; stList(); });
  stProgress(); stList();
}
