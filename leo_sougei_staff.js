// レオ「送迎用職員の顔写真」（#leo/sougei_staff）。中村友香担当のボタンから開く。
// 表の見た目は紙の「レオ職員／山下　透和くんの送迎（毎週金曜日）」に合わせる。
// 写真の本体は非公開バケット leo-sougei-staff。公開URLは使わない。金斗雲・茶夢は触らない。
const SSP_BUCKET = 'leo-sougei-staff';
const SSP_MAX = 2 * 1024 * 1024;
const SSP_MIME = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const SSP_PATH = /^img\/[0-9a-f]{16,64}\.(png|jpg|jpeg|webp)$/;
const SSP_TITLE = 'レオ職員';
const SSP_SUB = '山下　透和くんの送迎（毎週金曜日）';
const SSP_SQL = 'supabase/leo_sougei_staff.sql';
const SSP_SEED = [
  { id: 'demo-1', name: '齊藤　連', sort_order: 10, photo_path: '', demo_photo: 'saito.png' },
  { id: 'demo-2', name: '中村　友香', sort_order: 20, photo_path: '', demo_photo: 'nakamura_yuka.png' },
  { id: 'demo-3', name: '中村　文', sort_order: 30, photo_path: '', demo_photo: 'nakamura_aya.png' },
  { id: 'demo-4', name: '下村　恵子', sort_order: 40, photo_path: '', demo_photo: 'shimomura.png' },
];
const SSP = { rows: [], sub: SSP_SUB, edit: false, adding: false, msg: '', err: false, sqlMissing: false, blobs: [] };
const sspKey = s => String(s || '').replace(/[\s\u3000]/g, '');
const sspCanOpen = () => {
  if (typeof DEMO !== 'undefined' && DEMO) return true;
  const me = String(typeof MY_FULL_NAME !== 'undefined' ? MY_FULL_NAME : '').replace(/[\s　]/g, '');
  const chair = typeof IS_CHAIR !== 'undefined' && IS_CHAIR;
  const mgr = typeof canManage === 'function' && canManage();
  return !!(chair || mgr || me === '中村友香');
};
const sspCanEdit = () => sspCanOpen();
function sspTok() { return (JSON.parse(localStorage.getItem('sess') || '{}').token) || ''; }
function sspPathUrl(p) { return String(p || '').split('/').map(encodeURIComponent).join('/'); }
function sspNewPath(ext) {
  const a = new Uint8Array(16); crypto.getRandomValues(a);
  return 'img/' + [...a].map(b => b.toString(16).padStart(2, '0')).join('') + '.' + ext;
}
function sspRevoke() {
  (SSP.blobs || []).forEach(u => { try { URL.revokeObjectURL(u); } catch (e) {} });
  SSP.blobs = [];
}
function sspSplitName(name) {
  const s = String(name || '').trim();
  const m = s.split(/[\s\u3000]+/).filter(Boolean);
  if (m.length >= 2) return [m[0], m.slice(1).join('　')];
  return [s, ''];
}
function sspNameHtml(name) {
  const [a, b] = sspSplitName(name);
  return `<span class="ssp-name"><span>${esc(a)}</span>${b ? `<span>${esc(b)}</span>` : ''}</span>`;
}
function sspIsSqlMissing(e) {
  const m = String(e && e.message || e || '');
  return /404|PGRST|leo_sougei_staff|schema cache|Could not find/i.test(m);
}
async function sspLoad() {
  sspRevoke();
  SSP.sqlMissing = false;
  if (DEMO) {
    if (!SSP.rows.length) SSP.rows = SSP_SEED.map(r => ({ ...r }));
    if (!SSP.sub) SSP.sub = SSP_SUB;
    return SSP.rows;
  }
  try {
    const rows = await sb('leo_sougei_staff?select=id,name,sort_order,photo_path&order=sort_order.asc,id.asc');
    SSP.rows = (rows || []).map(r => ({ id: r.id, name: r.name || '', sort_order: r.sort_order || 0, photo_path: r.photo_path || '' }));
    if (!SSP.rows.length) SSP.rows = SSP_SEED.map((r, i) => ({ id: 'seed-' + (i + 1), name: r.name, sort_order: r.sort_order, photo_path: '', seed: true }));
    try {
      const meta = await sb('leo_sougei_staff_meta?id=eq.1&select=subtitle');
      SSP.sub = (meta && meta[0] && meta[0].subtitle) ? meta[0].subtitle : SSP_SUB;
    } catch (e2) { SSP.sub = SSP.sub || SSP_SUB; }
    return SSP.rows;
  } catch (e) {
    if (sspIsSqlMissing(e)) {
      SSP.sqlMissing = true;
      SSP.rows = SSP_SEED.map((r, i) => ({ id: 'seed-' + (i + 1), name: r.name, sort_order: r.sort_order, photo_path: '', seed: true }));
      SSP.sub = SSP.sub || SSP_SUB;
      return SSP.rows;
    }
    throw e;
  }
}
async function sspImgBlobUrl(row) {
  if (DEMO) {
    if (row.demo_src) return row.demo_src;
    if (row.demo_photo) {
      try {
        const r = await fetch('local-sougei-staff/' + row.demo_photo, { cache: 'no-store' });
        if (r.ok) return URL.createObjectURL(await r.blob());
      } catch (e) {}
    }
    return '';
  }
  const path = row && row.photo_path;
  if (!path || !SSP_PATH.test(path)) return '';
  const s = JSON.parse(localStorage.getItem('sess') || '{}');
  if (!DEMO && s.exp && s.exp < Date.now() + 30000) await refreshSess();
  const r = await fetch(C.supabaseUrl + '/storage/v1/object/authenticated/' + SSP_BUCKET + '/' + sspPathUrl(path), {
    headers: { apikey: C.supabaseKey, Authorization: 'Bearer ' + sspTok() }
  });
  if (r.status === 401 && await refreshSess()) return sspImgBlobUrl(row);
  if (!r.ok) throw new Error('写真を読めませんでした（' + r.status + '）');
  return URL.createObjectURL(await r.blob());
}
async function sspShowPhotos() {
  const imgs = [...document.querySelectorAll('#ssp_sheet img.ssp-photo')];
  for (const img of imgs) {
    const id = img.dataset.id;
    const row = SSP.rows.find(r => String(r.id) === String(id));
    if (!row) continue;
    try {
      const url = await sspImgBlobUrl(row);
      if (!url) { img.replaceWith(sspEmptyPhoto(row)); continue; }
      if (url.startsWith('blob:')) SSP.blobs.push(url);
      img.src = url;
      img.hidden = false;
    } catch (e) {
      img.replaceWith(sspEmptyPhoto(row, e.message));
    }
  }
}
function sspEmptyPhoto(row, err) {
  const span = document.createElement('span');
  span.className = 'ssp-photo ssp-photo-empty';
  span.dataset.id = row && row.id != null ? String(row.id) : '';
  span.title = err || '写真はまだありません';
  span.textContent = '';
  return span;
}
async function sspUpload(file) {
  const ext = SSP_MIME[file.type];
  if (!ext) throw new Error('PNG・JPEG・WebP の画像を選んでください。');
  if (file.size > SSP_MAX) throw new Error('画像は2MBまでです。');
  if (DEMO) {
    return { demo_src: await new Promise((ok, ng) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = ng; fr.readAsDataURL(file); }) };
  }
  const path = sspNewPath(ext);
  const r = await fetch(C.supabaseUrl + '/storage/v1/object/' + SSP_BUCKET + '/' + sspPathUrl(path), {
    method: 'POST',
    headers: { apikey: C.supabaseKey, Authorization: 'Bearer ' + sspTok(), 'Content-Type': file.type, 'x-upsert': 'false' },
    body: file
  });
  if (r.status === 401 && await refreshSess()) return sspUpload(file);
  if (!r.ok) throw new Error('写真を保存できませんでした（' + r.status + '）。管理者が ' + SSP_SQL + ' を実行したか確認してください。');
  return { photo_path: path };
}
async function sspRemoveFile(path) {
  if (!path || !SSP_PATH.test(path) || DEMO) return;
  await fetch(C.supabaseUrl + '/storage/v1/object/' + SSP_BUCKET, {
    method: 'DELETE',
    headers: { apikey: C.supabaseKey, Authorization: 'Bearer ' + sspTok(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefixes: [path] })
  }).catch(() => {});
}
async function sspEnsureSeeded() {
  if (DEMO || SSP.sqlMissing) return;
  const rows = await sb('leo_sougei_staff?select=id,name');
  if (rows && rows.length) return;
  await sb('leo_sougei_staff', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(SSP_SEED.map(r => ({ name: r.name, sort_order: r.sort_order }))) });
}
async function sspRedraw() {
  const v = $('view'); if (!v) return;
  const back = v.querySelector('button.back');
  await sspLoad();
  v.innerHTML = (back ? back.outerHTML : `<button class="back" onclick="location.hash='leo'">← レオへ</button>`) + sspView();
  await sspShowPhotos();
}
const SSP_CSS = `.ssp{max-width:100%;min-width:0}
.ssp-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}
.ssp-bar button{width:auto;font-size:16px;padding:8px 14px;margin:0}
.ssp-msg{font-weight:700;margin:6px 0;color:#1d6b3a}.ssp-msg.err{color:#c00}
.ssp-add{border:2px solid #e8833a;border-radius:8px;background:#fff8f0;padding:10px 12px;margin:8px 0;max-width:100%;box-sizing:border-box}
.ssp-add h4{margin:2px 0 8px}
.ssp-add label{display:block;font-weight:700;margin:8px 0 2px}
.ssp-add input[type=text],.ssp-add input[type=file]{width:100%;max-width:100%;box-sizing:border-box;font-size:16px;padding:8px;margin:0}
.ssp-sheet{background:#fff;color:#111;box-sizing:border-box;max-width:100%;overflow:hidden}
.ssp-tbl{width:100%;border-collapse:collapse;table-layout:fixed;background:#fff;color:#111}
.ssp-tbl th,.ssp-tbl td,html.th-planet body.ui-app .ssp-tbl th,html.th-planet body.ui-app .ssp-tbl td{border:2px solid #111!important;background:#fff!important;color:#111!important;vertical-align:middle}
.ssp-tbl th{text-align:center;padding:10px 8px}
.ssp-sheet h3{margin:0;font-size:28px;letter-spacing:.18em;font-weight:800;color:#111}
.ssp-sub{margin:0;font-size:15px;font-weight:500;color:#111}
.ssp-sub-in{width:100%;max-width:100%;box-sizing:border-box;font-size:15px;padding:6px 8px;margin:0;text-align:center}
.ssp-ph{width:118px;text-align:center;padding:8px 6px}
.ssp-nm{padding:8px 16px}
.ssp-photo{width:92px;height:92px;border-radius:50%;object-fit:cover;background:#f3f3f3;display:block;margin:0 auto}
.ssp-photo-empty{border:1px dashed #bbb;box-sizing:border-box}
.ssp-name{display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:30px;font-weight:800;line-height:1.2;color:#111;padding:0 8px}
.ssp-name span{overflow-wrap:anywhere}
.ssp-edit{display:flex;flex-direction:column;gap:6px;min-width:0}
.ssp-edit input[type=text]{width:100%;max-width:100%;box-sizing:border-box;font-size:16px;padding:6px 8px;margin:0}
.ssp-edit-act,.ssp-ord{display:flex;flex-wrap:wrap;gap:6px}
.ssp-edit-act button,.ssp-ord button{width:auto;font-size:13px;padding:6px 8px;margin:0}
@media (max-width:640px){.ssp-sheet h3{font-size:24px}.ssp-name{font-size:22px;padding:0 4px}.ssp-photo{width:76px;height:76px}.ssp-ph{width:96px;padding:6px 4px}.ssp-nm{padding:6px 8px}.ssp-sub{font-size:13px}}
@media (max-width:390px){.ssp-name{font-size:18px}.ssp-photo{width:64px;height:64px}.ssp-ph{width:80px}}
@media print{
  @page{size:A4 portrait;margin:12mm}
  html,body{background:#fff !important}
  body *{visibility:hidden !important}
  #ssp_sheet,#ssp_sheet *{visibility:visible !important}
  #ssp_sheet{position:absolute;left:0;top:0;width:100%;padding:0}
  .ssp-noprint,.ssp-edit-act,.ssp-ord,.ssp-add,.ssp-bar,.ssp-msg,.ssp .note,button.back{display:none !important;visibility:hidden !important}
  .ssp-sheet h3{font-size:26pt}
  .ssp-sub{font-size:13pt}
  .ssp-name{font-size:26pt}
  .ssp-photo{width:28mm;height:28mm;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .ssp-tbl tr{page-break-inside:avoid}
  .ssp-ph{width:36mm}
  .ssp-edit input[type=text]{border:0;padding:0;font-size:26pt;font-weight:800}
  .ssp-sub-in{border:0;padding:0;font-size:13pt;background:transparent}
}`;
function sspView() {
  if (!sspCanOpen()) return `<div class="ssp"><h3>送迎用職員の顔写真</h3><p>この画面を開く権限がありません。</p></div>`;
  const can = sspCanEdit();
  const rows = SSP.rows.slice().sort((a, b) => (a.sort_order - b.sort_order) || String(a.id).localeCompare(String(b.id)));
  const body = rows.map((r, i) => {
    const photo = `<img class="ssp-photo" data-id="${esc(String(r.id))}" alt="${esc(r.name)}の顔写真" hidden>`;
    if (!SSP.edit) return `<tr><td class="ssp-ph">${photo}</td><td class="ssp-nm">${sspNameHtml(r.name)}</td></tr>`;
    return `<tr class="ssp-edit-row"><td class="ssp-ph">${photo}</td><td class="ssp-nm">
      <div class="ssp-edit">
        <input type="text" data-id="${esc(String(r.id))}" value="${esc(r.name)}" aria-label="名前">
        <div class="ssp-edit-act">
          <button type="button" class="back" onclick="sspPickPhoto('${esc(String(r.id))}')">写真を変える</button>
          <button type="button" class="back" onclick="sspDelete('${esc(String(r.id))}')">この行を消す</button>
        </div>
        <div class="ssp-ord">
          <button type="button" class="back" onclick="sspMove('${esc(String(r.id))}',-1)" ${i === 0 ? 'disabled' : ''}>上へ</button>
          <button type="button" class="back" onclick="sspMove('${esc(String(r.id))}',1)" ${i === rows.length - 1 ? 'disabled' : ''}>下へ</button>
        </div>
      </div></td></tr>`;
  }).join('');
  const addBox = SSP.adding ? `<div class="ssp-add ssp-noprint" id="ssp_add"><h4>新しい職員を足す</h4>
      <label for="ssp_new_name">名前</label><input type="text" id="ssp_new_name" maxlength="40" placeholder="例：山田　太郎">
      <label for="ssp_new_file">顔写真（PNG・JPEG・WebP、2MBまで）</label>
      <input type="file" id="ssp_new_file" accept="image/png,image/jpeg,image/webp">
      <div class="ssp-bar"><button type="button" onclick="sspSaveNew()">保存</button> <button type="button" class="back" onclick="sspCancelAdd()">やめる</button></div>
      <p id="ssp_add_msg" class="ssp-msg"></p></div>` : '';
  const bar = SSP.edit
    ? `<button type="button" onclick="sspSaveEdit()">保存</button> <button type="button" class="back" onclick="sspCancel()">やめる</button>`
    : `<button type="button" onclick="window.print()">🖨️ 印刷（A4・縦）</button>${can ? ` <button type="button" class="back" onclick="sspEditStart()">✏️ 名前・写真・並びを直す</button> <button type="button" class="back" onclick="sspAddStart()">＋ 新しい職員を足す</button>` : ''}`;
  const sqlNote = SSP.sqlMissing ? `<p class="note ssp-noprint">保存するには、管理者が ${esc(SSP_SQL)} を実行する必要があります。いまは最初の4人の名前だけ出しています。</p>` : '';
  const subHtml = SSP.edit
    ? `<input class="ssp-sub-in" id="ssp_sub_in" type="text" maxlength="80" value="${esc(SSP.sub || SSP_SUB)}" aria-label="レオ職員の下の行">`
    : `<p class="ssp-sub">${esc(SSP.sub || SSP_SUB)}</p>`;
  return `<div class="ssp"><style>${SSP_CSS}</style>${typeof demoNote === 'function' ? demoNote() : ''}
    <p class="note ssp-noprint">レオの担当者だけが見られます。写真は公開のリンクにはしません。印刷はブラウザの印刷から出せます。Excelは使いません。PDFにするときは、印刷画面で保存先をPDFにしてください。</p>
    ${sqlNote}
    ${SSP.edit ? '<p class="note ssp-noprint">「レオ職員」のすぐ下の行も、ここで直せます。</p>' : ''}
    <div class="ssp-bar ssp-noprint">${bar}</div>
    <p id="ssp_msg" class="ssp-msg${SSP.err ? ' err' : ''} ssp-noprint">${esc(SSP.msg)}</p>
    ${addBox}
    <input type="file" id="ssp_photo_file" accept="image/png,image/jpeg,image/webp" hidden>
    <div class="ssp-sheet" id="ssp_sheet"><table class="ssp-tbl"><thead><tr><th colspan="2"><h3>${esc(SSP_TITLE)}</h3></th></tr><tr><th colspan="2">${subHtml}</th></tr></thead><tbody>${body}</tbody></table></div></div>`;
}
window.sspEditStart = () => { SSP.edit = true; SSP.adding = false; SSP.msg = ''; SSP.err = false; sspRedraw(); };
window.sspCancel = () => { SSP.edit = false; SSP.adding = false; SSP.msg = ''; SSP.err = false; if (!DEMO) SSP.rows = []; sspRedraw(); };
window.sspAddStart = () => { SSP.adding = true; SSP.edit = false; SSP.msg = ''; SSP.err = false; sspRedraw().then(() => { const el = $('ssp_add'); if (el) el.scrollIntoView({ block: 'start' }); }); };
window.sspCancelAdd = () => { SSP.adding = false; sspRedraw(); };
window.sspPickPhoto = id => {
  const file = $('ssp_photo_file'); if (!file) return;
  file.onchange = () => { if (file.files && file.files[0]) sspReplacePhoto(id, file.files[0]); file.value = ''; };
  file.click();
};
async function sspReplacePhoto(id, file) {
  const row = SSP.rows.find(r => String(r.id) === String(id));
  if (!row || !file) return;
  try {
    const up = await sspUpload(file);
    if (DEMO) { row.demo_src = up.demo_src; SSP.msg = '見本なので、写真は画面の中だけです。'; SSP.err = false; await sspRedraw(); return; }
    if (SSP.sqlMissing || row.seed) throw new Error('保存するには、管理者が ' + SSP_SQL + ' を実行する必要があります。');
    const old = row.photo_path;
    await sb(`leo_sougei_staff?id=eq.${encodeURIComponent(row.id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ photo_path: up.photo_path, updated_at: new Date().toISOString() }) });
    if (old && old !== up.photo_path) await sspRemoveFile(old);
    SSP.rows = []; SSP.msg = '写真を保存しました。'; SSP.err = false; await sspRedraw();
  } catch (e) { SSP.msg = e.message; SSP.err = true; const m = $('ssp_msg'); if (m) { m.textContent = e.message; m.className = 'ssp-msg err ssp-noprint'; } }
}
window.sspSaveEdit = async () => {
  const ins = [...document.querySelectorAll('#ssp_sheet input[type=text][data-id]')];
  const sub = String(($('ssp_sub_in') && $('ssp_sub_in').value) || '').trim();
  try {
    if (!sub) throw new Error('「レオ職員」の下の行を空にはできません。');
    if (sub !== (SSP.sub || SSP_SUB)) {
      if (DEMO) SSP.sub = sub;
      else {
        if (SSP.sqlMissing) throw new Error('保存するには、管理者が ' + SSP_SQL + ' を実行する必要があります。');
        await sb('leo_sougei_staff_meta?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([{ id: 1, subtitle: sub, updated_at: new Date().toISOString() }]) });
        SSP.sub = sub;
      }
    }
    for (const inp of ins) {
      const name = String(inp.value || '').trim();
      if (!name) throw new Error('名前を空にはできません。');
      const row = SSP.rows.find(r => String(r.id) === String(inp.dataset.id));
      if (!row || row.name === name) continue;
      if (DEMO) { row.name = name; continue; }
      if (SSP.sqlMissing || row.seed) throw new Error('保存するには、管理者が ' + SSP_SQL + ' を実行する必要があります。');
      await sb(`leo_sougei_staff?id=eq.${encodeURIComponent(row.id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ name, updated_at: new Date().toISOString() }) });
    }
    SSP.edit = false; SSP.msg = DEMO ? '見本なので、保存は画面の中だけです。' : '保存しました。'; SSP.err = false;
    if (!DEMO) SSP.rows = [];
    await sspRedraw();
  } catch (e) { SSP.msg = e.message; SSP.err = true; const m = $('ssp_msg'); if (m) { m.textContent = e.message; m.className = 'ssp-msg err ssp-noprint'; } }
};
window.sspMove = async (id, dir) => {
  const rows = SSP.rows.slice().sort((a, b) => (a.sort_order - b.sort_order) || String(a.id).localeCompare(String(b.id)));
  const i = rows.findIndex(r => String(r.id) === String(id));
  const j = i + dir;
  if (i < 0 || j < 0 || j >= rows.length) return;
  const a = rows[i], b = rows[j];
  const ao = a.sort_order, bo = b.sort_order;
  a.sort_order = bo; b.sort_order = ao;
  if (a.sort_order === b.sort_order) { a.sort_order = (j + 1) * 10; b.sort_order = (i + 1) * 10; }
  try {
    if (!DEMO) {
      if (SSP.sqlMissing || a.seed || b.seed) throw new Error('保存するには、管理者が ' + SSP_SQL + ' を実行する必要があります。');
      await sb(`leo_sougei_staff?id=eq.${encodeURIComponent(a.id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ sort_order: a.sort_order, updated_at: new Date().toISOString() }) });
      await sb(`leo_sougei_staff?id=eq.${encodeURIComponent(b.id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ sort_order: b.sort_order, updated_at: new Date().toISOString() }) });
      SSP.rows = [];
    }
    SSP.msg = ''; SSP.err = false; await sspRedraw();
  } catch (e) { SSP.msg = e.message; SSP.err = true; await sspRedraw(); }
};
window.sspDelete = async id => {
  const row = SSP.rows.find(r => String(r.id) === String(id));
  if (!row) return;
  if (!confirm(row.name + ' をこの表から消しますか？')) return;
  try {
    if (DEMO) { SSP.rows = SSP.rows.filter(r => String(r.id) !== String(id)); SSP.msg = '見本なので、画面の中だけ消しました。'; SSP.err = false; await sspRedraw(); return; }
    if (SSP.sqlMissing || row.seed) throw new Error('保存するには、管理者が ' + SSP_SQL + ' を実行する必要があります。');
    await sb(`leo_sougei_staff?id=eq.${encodeURIComponent(row.id)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
    if (row.photo_path) await sspRemoveFile(row.photo_path);
    SSP.rows = []; SSP.msg = '消しました。'; SSP.err = false; await sspRedraw();
  } catch (e) { SSP.msg = e.message; SSP.err = true; await sspRedraw(); }
};
window.sspSaveNew = async () => {
  const msg = $('ssp_add_msg');
  const name = String(($('ssp_new_name') && $('ssp_new_name').value) || '').trim();
  const file = $('ssp_new_file') && $('ssp_new_file').files && $('ssp_new_file').files[0];
  if (!name) { if (msg) { msg.textContent = '名前を入れてください。'; msg.className = 'ssp-msg err'; } return; }
  if (!file) { if (msg) { msg.textContent = '顔写真を選んでください。'; msg.className = 'ssp-msg err'; } return; }
  try {
    const up = await sspUpload(file);
    const next = (SSP.rows.reduce((m, r) => Math.max(m, r.sort_order || 0), 0) || 0) + 10;
    if (DEMO) {
      SSP.rows.push({ id: 'demo-' + Date.now(), name, sort_order: next, photo_path: '', demo_src: up.demo_src });
      SSP.adding = false; SSP.msg = '見本なので、保存は画面の中だけです。'; SSP.err = false; await sspRedraw(); return;
    }
    if (SSP.sqlMissing) throw new Error('保存するには、管理者が ' + SSP_SQL + ' を実行する必要があります。');
    await sspEnsureSeeded();
    await sb('leo_sougei_staff', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify([{ name, sort_order: next, photo_path: up.photo_path }]) });
    SSP.adding = false; SSP.rows = []; SSP.msg = '保存しました。'; SSP.err = false; await sspRedraw();
  } catch (e) { if (msg) { msg.textContent = e.message; msg.className = 'ssp-msg err'; } }
};
LEO_VIEWS.sougei_staff = async function () {
  SSP.edit = false; SSP.adding = false; SSP.msg = ''; SSP.err = false;
  if (!sspCanOpen()) return `<div class="ssp"><h3>送迎用職員の顔写真</h3><p>この画面を開く権限がありません。</p></div>`;
  try { await sspLoad(); } catch (e) { return `<div class="ssp"><h3>送迎用職員の顔写真</h3><p class="note" style="color:#c00">読み込めませんでした：${esc(e.message)}</p></div>`; }
  return sspView();
};
