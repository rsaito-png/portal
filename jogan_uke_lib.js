// 上限管理 受付所の共通計算（レオ側 leo_jogan_uke.js と先方の画面 jogan_uke.html の両方で使う）
// 児童の名前・受給者証番号はここに書かない（データはすべて Supabase）。
(function (G) {
  const LEO_NO = '2450201047', LEO_NAME = 'レオ', LEO_CONTACT = 'rsaito@psr-seishinkai.org';
  const ORG = '一般社団法人 心理社会的リハビリテーション・星心会';
  const KINDS = ['児童発達支援', '放課後等デイサービス', '保育所等訪問支援', '居宅訪問型児童発達支援', 'その他'];
  const yen = n => (n == null || n === '' || Number.isNaN(Number(n))) ? '—' : Math.round(Number(n)).toLocaleString('ja-JP');
  // 全角数字・カンマを許す。空は null、おかしいときは NaN
  function parseYen(raw) {
    if (raw == null) return null;
    const t = String(raw).trim().replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[,，円\s]/g, '');
    if (t === '') return null;
    if (!/^\d{1,8}$/.test(t)) return NaN;
    return Number(t);
  }
  // 1割（切り捨て）。無償化の子は0円
  const ichiwari = (total, mushouka) => mushouka ? 0 : Math.floor(Number(total || 0) / 10);
  // 各事業所の利用者負担額＝1割と上限月額の小さいほう
  const burdenOf = (total, cap, mushouka) => Math.min(ichiwari(total, mushouka), Number(cap || 0));
  // 上限額管理の計算。leo={total}、others=[{office_id, office_no, name, total}]（並び順＝項番）
  // 1：レオの負担額だけで上限に届く → 他の事業所は0
  // 2：合計が上限以下 → 調整しない（各事業所の負担額のまま）
  // 3：合計が上限を超える → レオを先に充て、残りを項番順に充てる
  function calc({ cap, mushouka, leo, others }) {
    cap = Number(cap || 0);
    const lines = [{ office_id: 'leo', office_no: LEO_NO, name: LEO_NAME, total: Number(leo.total || 0) }]
      .concat((others || []).map(o => ({ office_id: String(o.office_id), office_no: o.office_no, name: o.name, total: Number(o.total || 0) })));
    lines.forEach(l => { l.ichiwari = ichiwari(l.total, mushouka); l.burden = Math.min(l.ichiwari, cap); });
    const leoB = lines[0].burden, sum = lines.reduce((s, l) => s + l.burden, 0);
    let kind;
    if (cap > 0 && leoB >= cap) { kind = 1; lines.forEach((l, i) => { l.after = i === 0 ? cap : 0; }); }
    else if (sum <= cap) { kind = 2; lines.forEach(l => { l.after = l.burden; }); }
    else {
      kind = 3; let rem = cap - leoB;
      lines.forEach((l, i) => { if (i === 0) { l.after = leoB; return; } l.after = Math.max(0, Math.min(l.burden, rem)); rem -= l.after; });
    }
    lines.forEach((l, i) => { l.no = i + 1; });
    return { kind, cap, lines, sumTotal: lines.reduce((s, l) => s + l.total, 0), sumBurden: sum, sumAfter: lines.reduce((s, l) => s + l.after, 0) };
  }
  const KIND_TEXT = {
    1: '管理事業所で利用者負担額を充当したため、他事業所の利用者負担は発生しない。',
    2: '利用者負担額の合算額が、負担上限月額以下のため、調整事務は行わない。',
    3: '利用者負担額の合算額が、負担上限月額を超過するため、下記のとおり調整した。' };
  const KIND_SHORT = { 1: '1（レオで上限まで）', 2: '2（調整なし）', 3: '3（調整した）' };
  // 金額の警告：前月とまったく同じ／桁がおかしそう
  function warnings(total, prev) {
    const w = [];
    if (total == null || Number.isNaN(total)) return w;
    if (prev != null && Number(prev) === Number(total)) w.push('same');
    if (total > 0 && (total < 1000 || total >= 1000000)) w.push('digit');
    else if (prev > 0 && total > 0 && (total / prev >= 5 || total / prev <= 0.2)) w.push('digit');
    return w;
  }
  const WARN_TEXT = { same: '前の月とまったく同じ金額です', digit: '桁がおかしいかもしれません' };
  function era(ym) {
    const [y, m] = String(ym).split('-').map(Number);
    return { y, m, r: y - 2018, label: `令和${y - 2018}年${m}月分` };
  }
  const md = d => { const x = new Date(String(d).slice(0, 10) + 'T00:00:00+09:00'); return `${x.getMonth() + 1}月${x.getDate()}日（${'日月火水木金土'[x.getDay()]}）`; };
  // リンク期限（timestamptz・翌日0時）→ 最終日
  const lastDay = ts => new Date(new Date(ts).getTime() - 1).toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' });
  // 月末に送る案内（齊藤連の名義）。送信はしない：画面に出してコピーするだけ
  function guide({ ym, officeName, contactName, email, url, deadline, expiresAt }) {
    const e = era(ym);
    const subject = `【レオ】上限額管理 ${e.y}年${e.m}月分 総費用額のご入力のお願い`;
    const body = `${officeName}\n${contactName ? contactName + '様' : 'ご担当者様'}\n\n平素より大変お世話になっております。\nレオの齊藤です。\n\n${e.m}月分の上限額管理のため、総費用額のご入力をお願いします。\n下のリンクを開き、貴事業所の事業所番号を入れると入力画面が出ます。\n受給者証番号はこちらで入れてあります。総費用額とご担当者の連絡先だけお願いします。\n\n入力用リンク：${url}\nご入力の締切：${md(deadline)}\nリンクの期限：${md(lastDay(expiresAt))}\n\n管理結果と結果票も、同じリンクから受け取れます。\nご不明な点は ${LEO_CONTACT} までご連絡ください。\n\nどうぞよろしくお願いいたします。\n\n${ORG}\nレオ（事業所番号 ${LEO_NO}）\n齊藤 連\n${LEO_CONTACT}`;
    return { to: email || '', subject, body };
  }
  const escH = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // 結果票（印刷して PDF に保存）。社内メモは載せない
  function sheetHtml(s) {
    const e = era(s.ym);
    const rows = s.lines.map(l => `<tr><td>${l.no}</td><td>${escH(l.office_no || '')}</td><td>${escH(l.name)}</td><td class="n">${yen(l.total)}</td><td class="n">${yen(l.burden)}</td><td class="n">${yen(l.after)}</td></tr>`).join('');
    const opts = [1, 2, 3].map(k => `<div class="${k === s.kind ? 'on' : ''}">${k}　${KIND_TEXT[k]}</div>`).join('');
    return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>上限額管理結果票 ${e.label}</title><style>
      @page{size:A4;margin:16mm}body{font-family:"Noto Serif JP","Yu Mincho",serif;color:#111;font-size:12.5px}
      h1{text-align:center;font-size:19px;letter-spacing:.2em;margin:0 0 4px}.ym{text-align:right;margin-bottom:12px}
      table{border-collapse:collapse;width:100%}td,th{border:1px solid #333;padding:5px 6px}th{background:#f1ede4;font-weight:normal}
      .meta td:first-child{width:28%;background:#f7f4ee}.n{text-align:right;font-variant-numeric:tabular-nums}
      .res{margin:12px 0;border:1px solid #333;padding:8px}.res div{padding:2px 0;color:#555}.res div.on{color:#000;font-weight:bold}
      .res div.on::before{content:"◎ "}.big{font-size:15px}.ver{color:#666;font-size:10.5px;margin-top:10px;text-align:right}
      .noprint{margin:10px 0}@media print{.noprint{display:none}}
    </style></head><body>
      <div class="noprint"><button onclick="print()">印刷・PDFに保存</button></div>
      <h1>利用者負担上限額管理結果票</h1><div class="ym">${e.label}</div>
      <table class="meta"><tr><td>市町村番号</td><td>${escH(s.city_no || '')}</td></tr>
      <tr><td>受給者証番号</td><td>${escH(s.jukyusha_no || '')}</td></tr>
      <tr><td>支給決定保護者</td><td>${escH(s.guardian || '')}</td></tr>
      <tr><td>支給決定に係る障害児</td><td>${escH(s.child || '')}</td></tr>
      <tr><td>利用者負担上限月額</td><td class="big">${yen(s.cap)} 円</td></tr>
      <tr><td>管理事業所</td><td>指定事業所番号 ${LEO_NO}　名称 ${LEO_NAME}</td></tr></table>
      <div class="res"><b>利用者負担上限額管理結果　【 ${s.kind} 】</b>${opts}</div>
      <table><tr><th>項番</th><th>事業所番号</th><th>事業所名称</th><th>総費用額</th><th>利用者負担額</th><th>管理結果後利用者負担額</th></tr>${rows}
      <tr><td colspan="3" style="text-align:center">合計</td><td class="n">${yen(s.sumTotal)}</td><td class="n">${yen(s.sumBurden)}</td><td class="n">${yen(s.sumAfter)}</td></tr></table>
      <div class="ver">第${s.version || 1}版　作成日 ${escH(String(s.made_on || '').replace(/-/g, '/'))}</div>
    </body></html>`;
  }
  function openSheet(s) {
    const w = window.open('', '_blank');
    if (!w) { alert('別の画面を開けませんでした。ポップアップを許可してください。'); return; }
    w.document.open(); w.document.write(sheetHtml(s)); w.document.close();
  }
  const api = { LEO_NO, LEO_NAME, LEO_CONTACT, ORG, KINDS, yen, parseYen, ichiwari, burdenOf, calc, KIND_TEXT, KIND_SHORT, warnings, WARN_TEXT, era, md, lastDay, guide, sheetHtml, openSheet };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  G.JGU = api;
})(typeof window !== 'undefined' ? window : globalThis);
