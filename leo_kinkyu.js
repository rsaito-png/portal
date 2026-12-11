// レオ 緊急連絡（#leo/kinkyu）：利用者氏名・母の携帯・父の携帯の一覧。年齢が小さい子から順（生年月日）。
// 番号は leo_child_info（mother_mobile / father_mobile。レオの職員だけ読める）に入っている。このファイルには番号を書かない。
// 印刷は A4 縦。表だけが印刷される。番号を押すと電話がかかる（tel:）。
// 2026-12-11 「編集して保存」「新規入力」を追加。児童の登録はこの画面ではしない（利用者情報の「＋ 児童を追加」で登録した子がこの表に出る）。
const KK_DEMO = [['児童A', '090-0000-0001', '080-0000-0002'], ['児童B', '090-0000-0003', ''], ['児童C', '', '090-0000-0004']];
const KK = { rows: [], edit: false, isNew: false, msg: '', err: false };
const kkKey = s => String(s || '').replace(/[\s\u3000]/g, '');
const kkCanEdit = () => typeof canManage === 'function' ? canManage() : false;
const kkTel = v => { const t = String(v || '').trim(); if (!t) return ''; const d = t.replace(/[^\d+]/g, ''); return `<a class="kk-tel" href="tel:${esc(d)}">${esc(t)}</a>`; };
// 区切り（‐ − – ー など）はふつうのハイフンに、全角の数字は半角にする
function kkNormPhone(v) {
  let s = String(v || '').trim();
  s = s.replace(/[\uFF10-\uFF19]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  s = s.replace(/[\u2010-\u2015\u2212\u30FC\uFF0D\uFF70\u2500\u2015~〜\u301C]/g, '-');
  return s.replace(/\s+/g, '');
}
const kkPhoneOk = s => !s || /^[0-9+\-()]+$/.test(s);
async function kkLoad() {
  if (DEMO) { if (!KK.rows.length) KK.rows = KK_DEMO.map(([name, m, f], i) => ({ name, m, f, o: i, left: false })); return KK.rows; }
  const [info, kids] = await Promise.all([
    sb('leo_child_info?select=name,mother_mobile,father_mobile,sort_order,left_on&order=sort_order.asc.nullslast,name'),
    sb('leo_children?select=name,birth_date').catch(() => [])]);
  const birth = new Map((kids || []).map(k => [kkKey(k.name), k.birth_date || '']));
  const inInfo = new Set((info || []).map(r => kkKey(r.name)));
  const rows = (info || []).filter(r => r.name && !String(r.name).startsWith('※')).map((r, i) => ({ name: r.name, m: r.mother_mobile || '', f: r.father_mobile || '', left: !!r.left_on, has: true, b: birth.get(kkKey(r.name)) || '', o: r.sort_order == null ? 999 : r.sort_order, i }));
  // 利用者情報で登録されたのに leo_child_info の行がまだない子も、番号が空の行として後ろに出す（保存のときに行を作る）
  (kids || []).forEach((k, j) => { if (k.name && !String(k.name).startsWith('※') && !inInfo.has(kkKey(k.name))) rows.push({ name: k.name, m: '', f: '', left: false, has: false, b: k.birth_date || '', o: 999, i: 1000 + j }); });
  // 小さい子（生年月日が新しい子）が上。生年月日が分からない子は、いつもの並び（sort_order）で後ろに
  rows.sort((a, b) => (a.b && b.b) ? (b.b.localeCompare(a.b) || a.i - b.i) : (a.b ? -1 : b.b ? 1 : a.o - b.o || a.i - b.i));
  KK.rows = rows;
  return rows;
}
const KK_CSS = `.kk{max-width:100%;min-width:0}
.kk-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}
.kk-bar button{width:auto;font-size:16px;padding:8px 14px;margin:0}
.kk-msg{font-weight:700;margin:6px 0;color:#1d6b3a}.kk-msg.err{color:#c00}
.kk-new{border:2px solid #e8833a;border-radius:8px;background:#fff8f0;padding:10px 12px;margin:8px 0;max-width:100%;box-sizing:border-box}
.kk-new h4{margin:2px 0 8px}
.kk-new label{display:block;font-weight:700;margin:8px 0 2px}
.kk-new input,.kk-new select{width:100%;max-width:100%;box-sizing:border-box;font-size:16px;padding:8px;margin:0}
.kk-new .note{margin:8px 0 0}
.kk-sheet{background:#fff;color:#111;border:1px solid #ccd;border-radius:8px;padding:12px 10px;box-sizing:border-box;max-width:100%}
.kk-sheet h3{text-align:center;font-size:22px;margin:4px 0 10px;letter-spacing:.2em;color:#111}
.kk-tbl{width:100%;border-collapse:collapse;table-layout:fixed;display:table}
.kk-tbl tr{display:table-row}
.kk-tbl th,.kk-tbl td{display:table-cell;border:1px solid #333;padding:8px 4px;text-align:center;vertical-align:middle;font-size:15px;word-break:break-all;overflow-wrap:anywhere;color:#111;background:#fff}
.kk-tbl th{background:#eee;font-weight:700}
.kk-tbl th:first-child,.kk-tbl td:first-child{width:34%;text-align:left;padding-left:8px}
.kk-tbl a.kk-tel{color:#0b5cad;text-decoration:underline;white-space:nowrap}
.kk-tbl input.kk-in{width:100%;max-width:100%;min-width:0;box-sizing:border-box;font-size:14px;padding:6px 2px;margin:0;text-align:center}
@media (max-width:640px){.kk-tbl th,.kk-tbl td{font-size:14px;padding:8px 2px}.kk-tbl th:first-child,.kk-tbl td:first-child{width:32%;padding-left:6px}.kk-tbl input.kk-in{font-size:13px}}
@media print{
  @page{size:A4 portrait;margin:15mm}
  html,body{background:#fff !important}
  body *{visibility:hidden !important}
  #kk_sheet,#kk_sheet *{visibility:visible !important}
  #kk_sheet{position:absolute;left:0;top:0;width:100%;border:0;padding:0;box-shadow:none}
  .kk-sheet h3{font-size:22pt;margin:0 0 8mm}
  .kk-tbl th,.kk-tbl td{font-size:13pt;padding:3.2mm 2mm;border:.4mm solid #000;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .kk-tbl th{background:#eee}
  .kk-tbl a.kk-tel{color:#000;text-decoration:none}
  .kk-tbl input.kk-in{border:0;background:transparent;font-size:13pt;padding:0;color:#000}
  .kk-tbl tr{page-break-inside:avoid}
}`;
function kkRedraw() {
  const v = $('view'); if (!v) return;
  const back = v.querySelector('button.back');
  return kkLoad().then(kkView).then(h => { v.innerHTML = (back ? back.outerHTML : '') + h; });
}
function kkEditStart() { KK.edit = true; KK.isNew = false; KK.msg = ''; kkRedraw(); }
function kkCancel() { KK.edit = false; KK.isNew = false; KK.msg = ''; kkRedraw(); }
function kkNewStart() { KK.isNew = true; KK.edit = false; KK.msg = ''; kkRedraw().then(() => { const el = $('kk_new'); if (el) el.scrollIntoView({ block: 'start' }); }); }
async function kkPatch(name, m, f) {
  if (DEMO) { const r = KK.rows.find(x => x.name === name); if (r) { r.m = m; r.f = f; } return; }
  const res = await sb(`leo_child_info?name=eq.${encodeURIComponent(name)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ mother_mobile: m || null, father_mobile: f || null }) });
  if (Array.isArray(res) && !res.length) {
    const r = KK.rows.find(x => x.name === name);
    if (r && r.has === false) {
      await sb('leo_child_info?on_conflict=name', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify([{ name }]) });
      const res2 = await sb(`leo_child_info?name=eq.${encodeURIComponent(name)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ mother_mobile: m || null, father_mobile: f || null }) });
      if (Array.isArray(res2) && res2.length) { r.has = true; return; }
    }
    throw new Error('保存できませんでした（この番号を直せるのは、事務・管理者・児発管のかたです）。');
  }
}
async function kkSaveEdit() {
  const msg = $('kk_msg');
  const ins = [...document.querySelectorAll('#kk_sheet input.kk-in')];
  const by = new Map();
  for (const x of ins) {
    const i = +x.dataset.i, k = x.dataset.k, v = kkNormPhone(x.value);
    if (!kkPhoneOk(v)) { msg.textContent = '電話番号は数字とハイフンで入れてください。'; msg.className = 'kk-msg err'; x.focus(); return; }
    if (!by.has(i)) by.set(i, {});
    by.get(i)[k] = v;
  }
  const shown = KK.rows.filter(r => !r.left);
  const changes = [...by.entries()].map(([i, o]) => ({ r: shown[i], m: o.m ?? '', f: o.f ?? '' })).filter(c => c.r && (c.m !== (c.r.m || '') || c.f !== (c.r.f || '')));
  try {
    for (const c of changes) await kkPatch(c.r.name, c.m, c.f);
    KK.edit = false; KK.msg = changes.length ? (DEMO ? '見本なので、保存は画面の中だけです。' : '保存しました。') : '変わったところはありませんでした。'; KK.err = false;
    KK.rows = DEMO ? KK.rows : []; await kkRedraw();
  } catch (e) { msg.textContent = e.message; msg.className = 'kk-msg err'; }
}
async function kkSaveNew() {
  const msg = $('kk_new_msg');
  const sel = $('kk_new_name'), m = kkNormPhone($('kk_new_m').value), f = kkNormPhone($('kk_new_f').value);
  const name = sel ? sel.value : '';
  if (!name) { msg.textContent = '利用者を選んでください。'; msg.className = 'kk-msg err'; return; }
  if (!kkPhoneOk(m) || !kkPhoneOk(f)) { msg.textContent = '電話番号は数字とハイフンで入れてください。'; msg.className = 'kk-msg err'; return; }
  if (!m && !f) { msg.textContent = '母の携帯か父の携帯を入れてください。'; msg.className = 'kk-msg err'; return; }
  try {
    await kkPatch(name, m, f);
    KK.isNew = false; KK.err = false; KK.msg = DEMO ? '見本なので、保存は画面の中だけです。' : '保存しました。';
    KK.rows = DEMO ? KK.rows : []; await kkRedraw();
  } catch (e) { msg.textContent = e.message; msg.className = 'kk-msg err'; }
}
async function kkView() {
  const rows = KK.rows.filter(r => !r.left);
  const can = kkCanEdit();
  const body = rows.map((r, i) => `<tr><td>${esc(r.name)}</td>${KK.edit
    ? `<td><input class="kk-in" data-i="${i}" data-k="m" type="tel" inputmode="tel" value="${esc(r.m)}" aria-label="${esc(r.name)} 母の携帯"></td><td><input class="kk-in" data-i="${i}" data-k="f" type="tel" inputmode="tel" value="${esc(r.f)}" aria-label="${esc(r.name)} 父の携帯"></td>`
    : `<td>${kkTel(r.m)}</td><td>${kkTel(r.f)}</td>`}</tr>`).join('');
  // 新規入力の候補：この表に出ていて、母も父も空の子。表に出ていない在籍の子（leo_child_info に行がない子）も候補にする
  const cands = KK.rows.filter(r => !r.left && !r.m && !r.f);
  const newBox = KK.isNew ? `<div class="kk-new" id="kk_new"><h4>新規入力</h4>
      ${cands.length ? `<label for="kk_new_name">利用者氏名</label>
      <select id="kk_new_name"><option value="">選んでください</option>${cands.map(c => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('')}</select>
      <label for="kk_new_m">母の携帯</label><input id="kk_new_m" type="tel" inputmode="tel">
      <label for="kk_new_f">父の携帯</label><input id="kk_new_f" type="tel" inputmode="tel">
      <div class="kk-bar"><button onclick="kkSaveNew()">保存</button> <button onclick="kkCancel()">やめる</button></div>`
      : `<p>番号がまだ入っていない子はいません。すでに入っている番号は「編集して保存」で直せます。</p><div class="kk-bar"><button onclick="kkCancel()">閉じる</button></div>`}
      <p id="kk_new_msg" class="kk-msg"></p>
      <p class="note">新しく入る子は、先に <a href="#leo/userinfo">利用者情報</a> の「＋ 児童を追加」で登録してください。登録するとこの一覧に出るので、ここで番号を入れられます。</p></div>` : '';
  const bar = KK.edit
    ? `<button onclick="kkSaveEdit()">保存</button> <button onclick="kkCancel()">やめる</button>`
    : `<button onclick="window.print()">🖨️ 印刷（A4・縦）</button>${can ? ` <button onclick="kkEditStart()">✏️ 編集して保存</button> <button onclick="kkNewStart()">＋ 新規入力</button>` : ''}`;
  return `<div class="kk"><style>${KK_CSS}</style>${typeof demoNote === 'function' ? demoNote() : ''}
    <p class="note">年齢が小さい子から順です。${KK.edit ? '番号を直したら「保存」を押してください。空にしてもかまいません。' : '番号を押すと電話がかかります。'}</p>
    <div class="kk-bar">${bar}</div>
    <p id="kk_msg" class="kk-msg${KK.err ? ' err' : ''}">${esc(KK.msg)}</p>
    ${newBox}
    <div class="kk-sheet" id="kk_sheet"><h3>緊急連絡</h3>
      <table class="kk-tbl"><thead><tr><th>利用者氏名</th><th>母の携帯</th><th>父の携帯</th></tr></thead><tbody>${body || '<tr><td colspan="3">児童がいません</td></tr>'}</tbody></table></div></div>`;
}
LEO_VIEWS.kinkyu = async function () {
  KK.rows = []; KK.edit = false; KK.isNew = false; KK.msg = ''; KK.err = false;
  try { await kkLoad(); } catch (e) { return `<div class="kk"><h3>緊急連絡</h3><p class="note" style="color:#c00">読み込めませんでした：${esc(e.message)}</p></div>`; }
  return kkView();
};
