// レオ 緊急連絡（#leo/kinkyu）：利用者氏名・母の携帯・父の携帯の一覧。年齢が小さい子から順（生年月日）。
// 番号は leo_child_info（mother_mobile / father_mobile。レオの職員だけ読める）に入っている。このファイルには番号を書かない。
// 印刷は A4 縦。表だけが印刷される。番号を押すと電話がかかる（tel:）。
const KK_DEMO = [['児童A', '090-0000-0001', '080-0000-0002'], ['児童B', '090-0000-0003', ''], ['児童C', '', '090-0000-0004']];
const kkTel = v => { const t = String(v || '').trim(); if (!t) return ''; const d = t.replace(/[^\d+]/g, ''); return `<a class="kk-tel" href="tel:${esc(d)}">${esc(t)}</a>`; };
async function kkRows() {
  if (DEMO) return KK_DEMO.map(([name, m, f]) => ({ name, m, f }));
  const [info, kids] = await Promise.all([
    sb('leo_child_info?select=name,mother_mobile,father_mobile,sort_order&left_on=is.null&order=sort_order.asc.nullslast,name'),
    sb('leo_children?select=name,birth_date').catch(() => [])]);
  const birth = new Map((kids || []).map(k => [String(k.name).replace(/[\s\u3000]/g, ''), k.birth_date || '']));
  const rows = (info || []).filter(r => r.name && !String(r.name).startsWith('※')).map((r, i) => ({ name: r.name, m: r.mother_mobile || '', f: r.father_mobile || '', b: birth.get(String(r.name).replace(/[\s\u3000]/g, '')) || '', o: r.sort_order == null ? 999 : r.sort_order, i }));
  // 小さい子（生年月日が新しい子）が上。生年月日が分からない子は、いつもの並び（sort_order）で後ろに
  rows.sort((a, b) => (a.b && b.b) ? (b.b.localeCompare(a.b) || a.i - b.i) : (a.b ? -1 : b.b ? 1 : a.o - b.o || a.i - b.i));
  return rows;
}
const KK_CSS = `.kk{max-width:100%;min-width:0}
.kk-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}
.kk-bar button{width:auto;font-size:16px;padding:8px 16px;margin:0}
.kk-sheet{background:#fff;color:#111;border:1px solid #ccd;border-radius:8px;padding:12px 10px;box-sizing:border-box;max-width:100%}
.kk-sheet h3{text-align:center;font-size:22px;margin:4px 0 10px;letter-spacing:.2em;color:#111}
.kk-tbl{width:100%;border-collapse:collapse;table-layout:fixed;display:table}
.kk-tbl tr{display:table-row}
.kk-tbl th,.kk-tbl td{display:table-cell;border:1px solid #333;padding:8px 4px;text-align:center;vertical-align:middle;font-size:15px;word-break:break-all;overflow-wrap:anywhere;color:#111;background:#fff}
.kk-tbl th{background:#eee;font-weight:700}
.kk-tbl th:first-child,.kk-tbl td:first-child{width:34%;text-align:left;padding-left:8px}
.kk-tbl a.kk-tel{color:#0b5cad;text-decoration:underline;white-space:nowrap}
@media (max-width:640px){.kk-tbl th,.kk-tbl td{font-size:14px;padding:8px 2px}.kk-tbl th:first-child,.kk-tbl td:first-child{width:32%;padding-left:6px}}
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
  .kk-tbl tr{page-break-inside:avoid}
}`;
LEO_VIEWS.kinkyu = async function () {
  let rows;
  try { rows = await kkRows(); } catch (e) { return `<div class="kk"><h3>緊急連絡</h3><p class="note" style="color:#c00">読み込めませんでした：${esc(e.message)}</p></div>`; }
  const body = rows.map(r => `<tr><td>${esc(r.name)}</td><td>${kkTel(r.m)}</td><td>${kkTel(r.f)}</td></tr>`).join('');
  return `<div class="kk"><style>${KK_CSS}</style>${typeof demoNote === 'function' ? demoNote() : ''}
    <p class="note">年齢が小さい子から順です。番号を押すと電話がかかります。番号は「利用者情報」の連絡先とは別に、この表用に入れたものです。</p>
    <div class="kk-bar"><button onclick="window.print()">🖨️ 印刷（A4・縦）</button></div>
    <div class="kk-sheet" id="kk_sheet"><h3>緊急連絡</h3>
      <table class="kk-tbl"><thead><tr><th>利用者氏名</th><th>母の携帯</th><th>父の携帯</th></tr></thead><tbody>${body || '<tr><td colspan="3">児童がいません</td></tr>'}</tbody></table></div></div>`;
};
