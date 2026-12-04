// レオ 上限管理の送信（結果票＝パターンA／利用者負担額一覧表＝パターンB）。
// ポータルでPDFを作り、宛先・件名・本文・PDFを確かめてから「送信」で送信待ちにする。
// 実際の送信は Grok Bot の送信係が rsaito@psr-seishinkai.org の Gmail から行う（supabase/leo_jogan_send.sql）。
// 公開：window.leoJoganSend.open(child, ym) / openMonth(ym) / getStatus(ym) / refreshList()
// 差し込み：#leo/jogan_list の window.jgOnListRendered（td.jg-send-slot と #jg_month_actions）。
(function (g) {
  const LEO_NO = '2450201047';
  const TEST_TO = 'rsaito@psr-seishinkai.org';
  const BG = 'img/jogan/ichiran_tpl.png';
  const escS = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // 12/2 に送ったメールと同じ伏字：姓・名それぞれ2文字目・4文字目…を〇（1文字の名は後ろに〇）
  function maskName(name) {
    return String(name || '').trim().split(/[\s　]+/).filter(Boolean).map(p => {
      const a = [...p];
      if (a.length === 1) return a[0] + '〇';
      return a.map((c, i) => (i % 2 === 1 ? '〇' : c)).join('');
    }).join('');
  }
  function fileHead(name) { const a = [...String(name || '').trim()]; return (a[0] || '') + '〇'; }
  function ymParts(ym) { const m = /^(\d{4})-(\d{2})$/.exec(String(ym || '')); if (!m) return null; const y = +m[1], mo = +m[2]; return { y, m: mo, r: y - 2018 }; }
  function rLabel(ym) { const p = ymParts(ym); return p ? `R${p.r}.${p.m}` : ''; }
  const DOC = { kekka: '利用者負担上限額管理結果票', ichiran: '利用者負担額一覧表' };
  // 画面に出す呼び名（齊藤さん：「一覧表」という言葉は画面に出さない。PDF・件名・ファイル名は公式の書類名のまま）
  const DOC_UI = { kekka: '結果票', ichiran: 'レオの金額' };
  function mailFor(o) {
    const lab = rLabel(o.ym), mk = maskName(o.child), doc = DOC[o.kind];
    const subject = `${lab}月　${mk}様　${doc}`;
    const head = `${o.officeName} 御中` + (o.contactName ? `\n${o.contactName}様` : '');
    const body = `${head}\n\nいつもお世話になっております。レオです。\n${lab}月分 ${mk}様の${doc}をお送りいたします。\nご確認のほどよろしくお願いいたします。`;
    return { subject, body };
  }
  function fileName(kind, child, ym) { return `${fileHead(child)}様_${rLabel(ym)}${kind === 'kekka' ? '上限管理結果票' : '利用者負担額一覧表'}.pdf`; }

  // 利用者負担額一覧表（様式の画像の上に数字を置く。座標は pt、A4 595.3×841.9）
  const IC = {
    year: [82.34, 313.41], month: [[128.52, 313.41], [151.61, 313.41]],
    city: [86.16, 101.57, 116.98, 132.37, 147.76, 163.16], cityY: 372.31,
    cost: [340.25, 355.64, 371.04, 386.45, 401.82, 417.24], costY: 372.31,
    jno: [86.18, 101.58, 116.97, 132.38, 147.77, 163.16, 178.55, 193.97, 209.37, 224.77], jnoY: 391.94,
    no: [16.89, 391.94], name: [147.75, 411.57], service: [548.12, 372.31], date: [410.5, 117.12], to: [10.17, 234.91]
  };
  function ichiranHtml(d, bgUrl) {
    const p = ymParts(d.ym), mk = maskName(d.child);
    const c = (x, y, t, pt) => `<span class="c" style="left:${x}pt;top:${y}pt;font-size:${pt || 10}pt">${escS(t)}</span>`;
    const l = (x, y, t, pt) => `<span class="l" style="left:${x}pt;top:${y}pt;font-size:${pt || 12}pt">${escS(t)}</span>`;
    const digits = (xs, y, s, right) => { const a = [...String(s)]; const off = right ? xs.length - a.length : 0; return a.map((ch, i) => c(xs[i + off], y, ch)).join(''); };
    const mm = String(p.m), md = d.made_on ? d.made_on.split('-').map(Number) : null;
    const date = md ? `令和${md[0] - 2018}年${md[1]}月${md[2]}日` : '';
    const toPt = Math.min(12, 195 / Math.max(1, [...String(d.to_name || '')].length));
    return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>
      html,body{margin:0;padding:0;background:#fff}
      .pg{position:relative;width:595.3pt;height:841.9pt;background:url('${bgUrl}') 0 0/100% 100% no-repeat;font-family:"Noto Serif JP","Yu Mincho","Hiragino Mincho ProN","MS Mincho",serif;color:#000}
      .pg span{position:absolute;white-space:nowrap;line-height:1}.c{transform:translate(-50%,-50%)}.l{transform:translate(0,-50%)}
    </style></head><body><div class="pg">
      ${l(IC.date[0], IC.date[1], date, 12)}${l(IC.to[0], IC.to[1], d.to_name, toPt)}
      ${c(IC.year[0], IC.year[1], p.r, 11)}${mm.length === 2 ? c(IC.month[0][0], IC.month[0][1], mm[0], 11) + c(IC.month[1][0], IC.month[1][1], mm[1], 11) : c(IC.month[1][0], IC.month[1][1], mm, 11)}
      ${c(IC.no[0], IC.no[1], '1')}${digits(IC.city, IC.cityY, d.city_no || '')}${digits(IC.jno, IC.jnoY, d.jukyusha_no || '')}
      ${digits(IC.cost, IC.costY, d.cost, true)}${c(IC.name[0], IC.name[1], mk, 9)}${c(IC.service[0], IC.service[1], d.service || '', 10)}
    </div></body></html>`;
  }
  function kekkaHtml(sheet) {
    const J = g.JGU;
    return J.sheetHtml(sheet).replace(/<div class="noprint">[\s\S]*?<\/div>/, '')
      .replace('</style>', 'html,body{margin:0;background:#fff}body{box-sizing:border-box;width:794px;min-height:1123px;padding:16mm}</style>');
  }

  // 児童ごとの状態（秘書の進捗画面からも読む）
  // state: ready=送信可 / no_email=宛先未登録 / queued=送信待ち / sent=送信済み / received=結果票受領 / wait=待ち / none=不要 / ask=要確認 / failed=送信失敗
  const LABEL = { ready: '送信可', no_email: '宛先未登録', queued: '送信待ち', sent: '送信済み', received: '結果票受領', wait: '待ち', none: '不要', ask: '要確認', failed: '送信失敗' };
  function latestResult(results, child) {
    const rs = (results || []).filter(r => r.child === child && !r.is_test).sort((a, b) => (a.version || 0) - (b.version || 0));
    return rs[rs.length - 1] || null;
  }
  function sendsFor(sends, child, kind, version, officeKey) {
    return (sends || []).filter(s => !s.is_test && s.child === child && s.doc_kind === kind && s.status !== 'cancelled' && (version == null || s.doc_version === version)
      && (officeKey == null || (s.office_no || s.office_name) === officeKey));
  }
  function docState(list) {
    if (list.some(s => s.status === 'sent')) return 'sent';
    if (list.some(s => s.status === 'queued' || s.status === 'sending')) return 'queued';
    if (list.some(s => s.status === 'failed')) return 'failed';
    return null;
  }
  function childStatus(D, child) {
    const k = (D.kanri || []).find(x => x.child === child);
    if (!k) return { state: 'ask', label: '一覧に行なし', pattern: 'unknown', docs: [] };
    const month = (D.months || []).find(x => x.child === child) || {};
    const pat = k.pattern;
    const out = st => Object.assign({ pattern: pat }, st, { label: st.label || LABEL[st.state] });
    if (pat === 'none') return out({ state: 'none', docs: [] });
    if (pat === 'unknown') return out({ state: 'ask', docs: [] });
    if (pat === 'B') {
      if (/利用なし|手続き不要/.test(month.status || '')) return out({ state: 'none', label: '当月不要', docs: [] });
      const key = k.kanri_office_no || k.kanri_office_name;
      const list = sendsFor(D.sends, child, 'ichiran', null, null);
      const doc = { kind: 'ichiran', office_id: null, office_name: k.kanri_office_name, office_no: k.kanri_office_no, to_email: k.partner_email || '', contact_name: k.contact_name || '', key, version: 1, state: docState(list), sends: list };
      if (month.result_kind) return out({ state: 'received', label: `結果票受領【${month.result_kind}】${month.leo_burden != null ? '・レオ' + Number(month.leo_burden).toLocaleString() + '円' : ''}`, docs: [doc] });
      if (doc.state === 'sent') return out({ state: 'sent', label: 'レオの金額 送信済み（結果票待ち）', docs: [doc] });
      if (doc.state === 'queued') return out({ state: 'queued', docs: [doc] });
      if (!doc.to_email) return out({ state: 'no_email', docs: [doc] });
      return out({ state: doc.state === 'failed' ? 'failed' : 'ready', docs: [doc] });
    }
    // パターンA
    const res = latestResult(D.results, child);
    if (!res) return out({ state: 'wait', label: '待ち（他社分の集まり待ち）', docs: [] });
    if (res.provisional) return out({ state: 'wait', label: '待ち（見込みの結果票・未着あり）', docs: [], result: res });
    const docs = (res.lines || []).filter(l => String(l.office_id) !== 'leo').map(l => {
      const o = (D.offices || []).find(x => String(x.id) === String(l.office_id)) || {};
      const key = l.office_no || l.name, list = sendsFor(D.sends, child, 'kekka', res.version, key);
      return { kind: 'kekka', office_id: o.id || null, office_name: l.name, office_no: l.office_no, to_email: o.contact_email || '', contact_name: o.contact_name || '', key, version: res.version, state: docState(list), sends: list };
    });
    if (!docs.length) return out({ state: 'none', label: '送り先なし', docs, result: res });
    if (docs.every(d => d.state === 'sent')) return out({ state: 'sent', docs, result: res });
    if (docs.some(d => d.state === 'queued')) return out({ state: 'queued', docs, result: res });
    if (docs.some(d => !d.state && !d.to_email)) return out({ state: 'no_email', docs, result: res });
    return out({ state: docs.some(d => d.state === 'failed') ? 'failed' : 'ready', docs, result: res });
  }

  const api = { maskName, fileHead, rLabel, mailFor, fileName, ichiranHtml, kekkaHtml, childStatus, LABEL, TEST_TO, IC };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  g.leoJoganSend = Object.assign(g.leoJoganSend || {}, api);
  if (typeof document === 'undefined') return;

  // ===== ここから画面 =====
  const rpc = (fn, body) => sb('rpc/' + fn, { method: 'POST', body: JSON.stringify(body) });
  const fmtAt = t => t ? new Date(t).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
  const isTripL = d => !!d && !/送迎なし|保護者|なし/.test(d);
  const todayJ = () => (typeof today === 'function' ? today() : new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' }));
  let D = {}, CUR = null, POLL = null;

  async function load(ym) {
    const [kanri, months, results, sends, offices, kids, infos] = await Promise.all([
      sb('leo_jg_kanri?order=sort_no,child'),
      sb(`leo_jg_kanri_month?ym=eq.${ym}`),
      sb(`leo_jg_result?ym=eq.${ym}&is_test=eq.false&order=version`),
      sb(`leo_jg_send?ym=eq.${ym}&order=id&select=id,ym,child,doc_kind,doc_version,office_id,office_name,office_no,to_email,subject,filename,is_test,status,source,error,queued_by_name,queued_at,sent_at,created_at`),
      sb('leo_jg_office?is_test=eq.false&order=sort_no,id'),
      sb('leo_children?select=name,jukyusha_no,city_no,cap_monthly,mushouka,kind'),
      sb('leo_child_info?select=name,guardian_name').catch(() => [])]);
    D = { ym, kanri, months, results, sends, offices, kids, infos };
    return D;
  }
  async function getStatus(ym) {
    await load(ym);
    const out = {};
    (D.kanri || []).filter(k => k.active !== false).forEach(k => { out[k.child] = childStatus(D, k.child); });
    return out;
  }
  function loadScript(src) { return new Promise((ok, ng) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ng(new Error(src + ' を読めませんでした')); document.head.appendChild(s); }); }
  async function libs() {
    if (!g.html2canvas) await loadScript('vendor/html2canvas.min.js?v=1.4.1');
    if (!(g.jspdf && g.jspdf.jsPDF)) await loadScript('vendor/jspdf.umd.min.js?v=2.5.1');
  }
  // HTML → A4 1枚のPDF（画像）。プレビューと送るPDFは同じもの
  async function htmlToPdf(html) {
    await libs();
    const ifr = document.createElement('iframe');
    ifr.setAttribute('aria-hidden', 'true');
    ifr.style.cssText = 'position:fixed;left:-12000px;top:0;width:794px;height:1123px;border:0;background:#fff';
    document.body.appendChild(ifr);
    try {
      const doc = ifr.contentDocument; doc.open(); doc.write(html); doc.close();
      await new Promise(r => (doc.readyState === 'complete' ? r() : ifr.addEventListener('load', r, { once: true })));
      if (doc.fonts && doc.fonts.ready) await doc.fonts.ready;
      await Promise.all([...doc.images].map(im => (im.complete ? 0 : new Promise(r => { im.onload = im.onerror = r; }))));
      const bgs = [...doc.querySelectorAll('.pg')];
      if (bgs.length) await new Promise((ok, ng) => { const im = new Image(); im.onload = ok; im.onerror = () => ng(new Error('様式の画像を読めませんでした')); im.src = new URL(BG, location.href).href; });
      const canvas = await g.html2canvas(doc.body, { scale: 2, backgroundColor: '#ffffff', width: 794, height: 1123, windowWidth: 794, windowHeight: 1123, logging: false });
      const pdf = new g.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
      const jpg = canvas.toDataURL('image/jpeg', 0.9);
      pdf.addImage(jpg, 'JPEG', 0, 0, 210, 297);
      const uri = pdf.output('datauristring');
      return { b64: uri.slice(uri.indexOf(',') + 1), blob: pdf.output('blob'), img: jpg };
    } finally { ifr.remove(); }
  }
  // レオの総費用額を当月の日誌・実績から出す（全員まとめて。上限管理の工程画面・受付所・送信で同じものを使う）
  // 戻り値 { 児童名: { cost, how, warn[], ask[], c } }。ask＝要確認（記録の欠け）。欠けた日は金額に入れない。
  const COSTS = {};
  async function leoCostsForMonth(ym, force) {
    if (!force && COSTS[ym] && Date.now() - COSTS[ym].at < 20000) return COSTS[ym].p;
    const p = (async () => {
      const J = g.JGU, [y, m] = ym.split('-').map(Number), last = new Date(y, m, 0).getDate(), a = ym + '-01', b = `${ym}-${last}`;
      const [nikki, flags, jis, kids] = await Promise.all([
        sb(`leo_nikki?day=gte.${a}&day=lte.${b}&kind=in.(利用,欠席)&order=day,row_no&select=day,child,kind,service,start_time,end_time,pick_driver,drop_driver`),
        sb(`leo_day_flags?day=gte.${a}&day=lte.${b}&select=day,child,holiday,absent_support,kosodate`),
        sb(`leo_jisseki?day=gte.${a}&day=lte.${b}&select=day,child,start_time,end_time`),
        sb('leo_children')]);
      const jt = {}; (jis || []).forEach(j => { jt[j.day + j.child] = j; });   // 時間は実績記録を優先（請求元）
      (nikki || []).forEach(n => { const j = jt[n.day + n.child]; if (j && j.start_time) { n.start_time = j.start_time; n.end_time = j.end_time; } });
      const F = {}; (flags || []).forEach(f => { F[f.day + f.child] = f; });
      const K = {}; (kids || []).forEach(k => { K[k.name] = Object.assign({}, k, { contract_start: (k.contract_start || '').replace(/-/g, ''), first_date: (k.first_date || '').replace(/-/g, '') }); });
      const recs = (nikki || []).filter(n => n.child).map(n => { const f = F[n.day + n.child] || {}; return { day: n.day, child: n.child, status: n.kind === '欠席' ? '欠席' : '出席', start: n.start_time, end: n.end_time, pick: isTripL(n.pick_driver), drop: isTripL(n.drop_driver), holiday: f.holiday, absent_support: f.absent_support, kosodate: f.kosodate }; });
      const out = {}, names = [...new Set(recs.map(r => r.child))];
      if (ym >= J.KYOSEI_FROM) {
        names.forEach(n => { const c = J.leoCostKyosei(K[n], recs.filter(r => r.child === n));
          out[n] = { cost: c.cost, how: c.cost == null ? '' : `共生型・処遇改善Ⅲ込み（所定${c.sub.toLocaleString()}＋処遇改善Ⅲ${c.shogu.toLocaleString()}＝${c.units.toLocaleString()}単位）`, warn: c.warn || [], ask: c.ask || [], c }; });
      } else {
        if (!g.LeoBilling) await loadScript('leo_billing.js');
        const r = g.LeoBilling.build(ym.replace('-', ''), LEO_NO, K, recs, []);
        names.forEach(n => { const bl = r.bills.find(x => x.name === n), mine = (r.warn || []).filter(w => w.startsWith(n));
          out[n] = { cost: bl ? bl.cost : null, how: '請求CSVと同じ計算', warn: mine.filter(w => !/時間が無いか30分未満/.test(w)), ask: mine.filter(w => /時間が無いか30分未満/.test(w)), c: null }; });
      }
      return out;
    })();
    COSTS[ym] = { at: Date.now(), p };
    p.catch(() => { delete COSTS[ym]; });
    return p;
  }
  async function leoCost(ym, child) {
    const all = await leoCostsForMonth(ym);
    return all[child] || { cost: null, how: 'この月の日誌・実績がありません', warn: [], ask: [] };
  }

  function css() {
    if (document.getElementById('jgs_css')) return;
    const s = document.createElement('style'); s.id = 'jgs_css';
    s.textContent = `.jgs-ov{position:fixed;inset:0;background:rgba(20,20,20,.45);z-index:9000;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px 10px}
      .jgs-box{background:#fff;border-radius:12px;max-width:1100px;width:100%;padding:16px 18px;box-shadow:0 8px 30px rgba(0,0,0,.25);font-size:16px;line-height:1.55}
      .jgs-box h3{margin:0 0 8px}.jgs-x{float:right;font-size:15px}.jgs-doc{border:1px solid #d6d3cc;border-radius:10px;padding:12px;margin:12px 0;background:#faf8f4}
      .jgs-grid{display:grid;grid-template-columns:minmax(260px,1fr) minmax(300px,1.2fr);gap:14px}@media(max-width:820px){.jgs-grid{grid-template-columns:1fr}}
      .jgs-prev{width:100%;border:1px solid #bbb;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.15)}.jgs-doc pre{white-space:pre-wrap;background:#fff;border:1px solid #ddd;border-radius:6px;padding:8px;margin:4px 0;font-size:15px}
      .jgs-doc input{width:100%;max-width:26em}.jgs-tag{display:inline-block;padding:1px 9px;border-radius:999px;font-size:13px;font-weight:bold;border:1px solid currentColor}
      .jgs-ready{color:#166534}.jgs-sent{color:#1e3a8a}.jgs-queued{color:#9a3412}.jgs-no_email,.jgs-failed{color:#b91c1c}.jgs-wait,.jgs-none,.jgs-ask,.jgs-received{color:#52525b}
      .jgs-btn{font-size:16px;padding:8px 16px;border-radius:8px;border:0;background:#16a34a;color:#fff;font-weight:bold;cursor:pointer}.jgs-btn[disabled]{background:#9ca3af;cursor:not-allowed}
      .jgs-sub{font-size:14px;padding:6px 10px;border-radius:8px;border:1px solid #888;background:#fff;cursor:pointer}
      .jgs-box table{border-collapse:collapse;width:100%}.jgs-box th,.jgs-box td{border-bottom:1px solid #e5e7eb;padding:6px 8px;text-align:left;vertical-align:top}
      .jgs-msg{margin:8px 0;padding:8px 10px;border-radius:8px;background:#dcefe4}.jgs-err{background:#fde2e1}
      .jg-send-slot .jgs-slot{font-size:13px;padding:4px 8px;border-radius:7px;border:1px solid #888;background:#fff;cursor:pointer;white-space:nowrap}
      .jg-send-slot .jgs-slot.go{background:#16a34a;color:#fff;border-color:#16a34a;font-weight:bold}`;
    document.head.appendChild(s);
  }
  function close() {
    if (POLL) { clearInterval(POLL); POLL = null; } const o = document.getElementById('jgs_ov'); if (o) o.remove(); CUR = null;
    // 上限管理（工程）から開いたときは、閉じたら工程を描き直す（送った・受け取った分を進める）
    try { if (typeof location !== 'undefined' && /^#leo\/jogan_list(\?|$)/.test(location.hash) && !/tab=tanto/.test(location.hash) && typeof renderLeoView === 'function') renderLeoView('jogan_list'); } catch (e) { /* 描き直しは失敗しても閉じる */ }
  }
  function shell(inner) {
    css(); let o = document.getElementById('jgs_ov');
    if (!o) { o = document.createElement('div'); o.id = 'jgs_ov'; o.className = 'jgs-ov'; o.addEventListener('click', e => { if (e.target === o) close(); }); document.body.appendChild(o); }
    o.innerHTML = `<div class="jgs-box" role="dialog" aria-modal="true"><button type="button" class="jgs-sub jgs-x" onclick="leoJoganSend.close()">閉じる</button>${inner}</div>`;
    return o;
  }
  function historyHtml(child) {
    const rows = (D.sends || []).filter(s => s.child === child && s.status !== 'cancelled' && s.status !== 'ready');
    if (!rows.length) return '<p class="note">まだ送った記録はありません。</p>';
    const st = s => ({ sent: '送信済み', queued: '送信待ち', sending: '送信中', failed: '失敗' }[s.status] || s.status);
    return `<table><tr><th>日時（日本時間）</th><th>書類</th><th>宛先</th><th>状態</th><th>押した人</th></tr>${rows.map(s => `<tr><td>${fmtAt(s.sent_at || s.queued_at || s.created_at)}</td><td>${escS(DOC_UI[s.doc_kind] || DOC[s.doc_kind])}${s.doc_kind === 'kekka' ? '（第' + s.doc_version + '版）' : ''}</td>
      <td>${escS(s.office_name)}<br><small>${escS(s.to_email || '')}</small></td><td>${s.is_test ? '<b>テスト</b> ' : ''}${escS(st(s))}${s.error ? '<br><small style="color:#b91c1c">' + escS(s.error) + '</small>' : ''}</td><td>${escS(s.queued_by_name || '')}${s.source === 'manual_record' ? '<br><small>ポータル導入前（Gmail）</small>' : ''}</td></tr>`).join('')}</table>`;
  }
  const kidOf = n => (D.kids || []).find(k => k.name === n) || {};
  const guardianOf = n => ((D.infos || []).find(i => i.name === n) || {}).guardian_name || '';

  async function open(child, ym) {
    ym = ym || (D.ym) || todayJ().slice(0, 7);
    shell(`<h3>${escS(child)}　${escS(ym.replace('-', '年'))}月分の送信</h3><p>読み込み中…</p>`);
    try { await load(ym); } catch (e) { shell(`<h3>送信</h3><p class="jgs-msg jgs-err">読めませんでした：${escS(e.message)}</p>`); return; }
    const st = childStatus(D, child);
    CUR = { child, ym, st, docs: [], pdf: null };
    let head = `<h3>${escS(child)}　${escS(ym.replace('-', '年'))}月分の送信</h3>
      <p>状態：<span class="jgs-tag jgs-${st.state}">${escS(st.label)}</span>　${st.pattern === 'A' ? 'レオが管理（結果票を関係する事業所へ送る）' : st.pattern === 'B' ? '他社が管理（レオの金額を管理事業所へ送る）' : ''}</p>
      <p class="note">送信元は rsaito@psr-seishinkai.org（星心会　齊藤連）です。返事も rsaito@ に届きます。本文に署名は付けません。押す前に宛先・本文・PDFを確かめてください。</p>
      <div id="jgs_msg"></div>`;
    if (!st.docs.length) {
      shell(head + `<p>${st.state === 'wait' ? 'まだ送れません。他事業所の金額がそろい、結果票を作ると送れます（<a href="#leo/jogan_uke" onclick="leoJoganSend.close()">他事業所</a>）。' : 'この児童は送る書類がありません。'}</p><h4>送信の記録</h4>${historyHtml(child)}`);
      return;
    }
    shell(head + '<p>PDFを作っています…（数秒かかります）</p>');
    try {
      let html, payload;
      if (st.pattern === 'A') {
        const r = st.result, sh = Object.assign({}, r.sheet, { version: r.version, masked: false });
        html = kekkaHtml(sh); payload = { result_id: r.id, kind: r.result_kind, lines: r.lines };
      } else {
        const k = kidOf(child), c = await leoCost(ym, child), d0 = st.docs[0];
        if (c.cost == null) throw new Error('レオの総費用額を出せません：' + c.how);
        if ((c.ask || []).length) throw new Error('レオの金額に要確認があります（' + c.ask.join('／') + '）。日誌・実績を直してから送ってください');
        if (c.cost > 999999) throw new Error('総費用額が様式の桁を超えています');
        CUR.cost = c;
        const d = { ym, made_on: todayJ(), to_name: d0.office_name, city_no: k.city_no, jukyusha_no: k.jukyusha_no, child, cost: c.cost, service: k.kind };
        html = ichiranHtml(d, new URL(BG, location.href).href); payload = d;
      }
      CUR.pdf = await htmlToPdf(html); CUR.payload = payload;
      CUR.url = URL.createObjectURL(CUR.pdf.blob);
    } catch (e) { shell(head + `<p class="jgs-msg jgs-err">PDFを作れませんでした：${escS(e.message)}</p><h4>送信の記録</h4>${historyHtml(child)}`); return; }
    CUR.docs = st.docs.map(d => Object.assign({}, d, mailFor({ kind: d.kind, ym, child, officeName: d.office_name, contactName: d.contact_name }), { filename: fileName(d.kind, child, ym) }));
    render();
    if (st.pattern === 'B' && st.state !== 'received') {
      // 結果票の受領登録欄
    }
  }
  function docHtml(d, i) {
    const done = d.state === 'sent', q = d.state === 'queued';
    const tag = done ? '<span class="jgs-tag jgs-sent">送信済み</span>' : q ? '<span class="jgs-tag jgs-queued">送信待ち</span>' : d.state === 'failed' ? '<span class="jgs-tag jgs-failed">前回失敗</span>' : (d.to_email ? '<span class="jgs-tag jgs-ready">送信可</span>' : '<span class="jgs-tag jgs-no_email">宛先未登録</span>');
    return `<div class="jgs-doc"><b>${i + 1}. ${escS(d.office_name)}${d.office_no ? '（' + escS(d.office_no) + '）' : ''}</b>　${tag}
      <div class="jgs-grid"><div>
        <p style="margin:6px 0">宛先<br><input id="jgs_to_${i}" type="email" value="${escS(d.to_email)}" placeholder="未登録（入れて「宛先を保存」）"> <button type="button" class="jgs-sub" onclick="leoJoganSend._saveTo(${i})">宛先を保存</button></p>
        <p style="margin:6px 0">件名<pre>${escS(d.subject)}</pre></p>
        <p style="margin:6px 0">本文<pre>${escS(d.body)}</pre></p>
        <p style="margin:6px 0">添付：${escS(d.filename)}</p>
        <p style="margin:10px 0"><button type="button" class="jgs-btn" id="jgs_send_${i}" onclick="leoJoganSend._send(${i},false)" ${done || q || !d.to_email ? 'disabled' : ''}>${done ? '送信済み' : q ? '送信待ち' : 'この内容で送信'}</button>
          <button type="button" class="jgs-sub" onclick="leoJoganSend._send(${i},true)">テスト送信（齊藤さん宛）</button></p>
      </div><div><img class="jgs-prev" alt="添付PDFの中身" src="${CUR.pdf.img}"><p class="note">↑添付するPDFそのもの（A4・1枚）です。<a href="${CUR.url}" target="_blank" rel="noopener">PDFで開く</a>／<a href="${CUR.url}" download="${escS(d.filename)}">保存</a></p></div></div></div>`;
  }
  function receiveHtml() {
    const m = (D.months || []).find(x => x.child === CUR.child) || {};
    return `<div class="jgs-doc"><b>届いた結果票の受領登録</b>（管理事業所から結果票が届いたら入れます）
      <p>管理結果 <select id="jgs_rk"><option value="">選ぶ</option>${[1, 2, 3].map(n => `<option value="${n}"${Number(m.result_kind) === n ? ' selected' : ''}>【${n}】</option>`).join('')}</select>
        レオの負担額（円）<input id="jgs_lb" inputmode="numeric" style="width:8em" value="${m.leo_burden != null ? m.leo_burden : ''}">
        メモ <input id="jgs_rn" style="width:16em" value="${escS(m.note || '')}"> <button type="button" class="jgs-sub" onclick="leoJoganSend._receive()">受領を登録</button></p>
      ${m.received_at ? `<p class="note">登録済み：${fmtAt(m.received_at)}　${escS(m.status || '')}</p>` : ''}</div>`;
  }
  function render(msg, err) {
    if (!CUR) return;
    const st = CUR.st, c = CUR.cost;
    const extra = st.pattern === 'B' && c ? `<p class="note">レオの総費用額 <b>${Number(c.cost).toLocaleString()}円</b>（当月の日誌・実績から：${escS(c.how)}）。負担額の欄は空欄です（管理事業所が決めます）。${c.warn.length ? '注意：' + escS(c.warn.join('／')) : ''}</p>`
      : st.pattern === 'A' && st.result ? `<p class="note">管理結果【${st.result.result_kind}】（確定した第${st.result.version}版）。同じPDFを、下の事業所それぞれへ別々のメールで送ります。</p>` : '';
    shell(`<h3>${escS(CUR.child)}　${escS(CUR.ym.replace('-', '年'))}月分の送信</h3>
      <p>状態：<span class="jgs-tag jgs-${st.state}">${escS(st.label)}</span></p>
      <p class="note">送信元は rsaito@psr-seishinkai.org（星心会　齊藤連）。返事も rsaito@ に届き、控えも rsaito@ に残ります。本文に署名は付けません。</p>
      <div id="jgs_msg">${msg ? `<div class="jgs-msg${err ? ' jgs-err' : ''}">${msg}</div>` : ''}</div>${extra}
      ${CUR.docs.map(docHtml).join('')}${st.pattern === 'B' ? receiveHtml() : ''}<h4>送信の記録</h4>${historyHtml(CUR.child)}`);
  }
  async function reloadCur(msg, err) {
    if (!CUR) return; await load(CUR.ym);
    const st = childStatus(D, CUR.child); CUR.st = st;
    CUR.docs = CUR.docs.map(d => { const n = st.docs.find(x => x.key === d.key) || {}; return Object.assign({}, d, { state: n.state, to_email: n.to_email != null ? n.to_email : d.to_email }); });
    render(msg, err); refreshList();
  }
  async function saveTo(i) {
    const d = CUR.docs[i], v = (document.getElementById('jgs_to_' + i).value || '').trim();
    if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return alert('メールアドレスの形が違います');
    try {
      if (d.kind === 'kekka') { if (!d.office_id) throw new Error('事業所マスタにない事業所です（上限管理の「他事業所」で登録してください）'); await sb(`leo_jg_office?id=eq.${d.office_id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ contact_email: v || null }) }); }
      else await sb(`leo_jg_kanri?child=eq.${encodeURIComponent(CUR.child)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ partner_email: v || null }) });
      d.to_email = v; await reloadCur('宛先を保存しました。');
    } catch (e) { render('宛先を保存できませんでした：' + escS(e.message), true); }
  }
  async function send(i, test) {
    const d = CUR.docs[i];
    const to = test ? TEST_TO : (document.getElementById('jgs_to_' + i).value || '').trim();
    if (!test && !to) return alert('宛先がありません');
    if (!test && to !== d.to_email) return alert('宛先が保存されていません。「宛先を保存」を押してから送ってください。');
    const q = test ? `テストとして ${TEST_TO}（齊藤さん）だけに送ります。件名に【テスト】が付きます。よいですか？`
      : `${d.office_name}（${to}）へ\n「${d.subject}」\nを送ります。取り消せません。よいですか？`;
    if (!confirm(q)) return;
    const btn = document.getElementById('jgs_send_' + i); if (btn) { btn.disabled = true; btn.textContent = '送信中…'; }
    try {
      const id = await rpc('leo_jgs_prepare', { p_ym: CUR.ym, p_child: CUR.child, p_doc_kind: d.kind, p_doc_version: d.version || 1, p_result_id: (CUR.payload && CUR.payload.result_id) || null,
        p_office_id: d.office_id || null, p_office_name: d.office_name, p_office_no: d.office_no || null, p_to: to, p_subject: d.subject, p_body: d.body, p_filename: d.filename,
        p_payload: CUR.payload || null, p_pdf_b64: CUR.pdf.b64, p_is_test: !!test });
      await rpc('leo_jgs_send', { p_id: id });
      await reloadCur(test ? `テスト送信を受け付けました（${TEST_TO} 宛）。1〜2分で届きます。` : `${escS(d.office_name)}への送信を受け付けました。送信係が rsaito@ から送ります（1〜2分）。下の記録が「送信済み」になれば完了です。`);
      watch();
    } catch (e) { await reloadCur('送れませんでした：' + escS(e.message), true); }
  }
  function watch() {
    if (POLL) clearInterval(POLL); let n = 0;
    POLL = setInterval(async () => {
      n++; if (!CUR || n > 30) { clearInterval(POLL); POLL = null; return; }
      const busy = (D.sends || []).some(s => s.child === CUR.child && (s.status === 'queued' || s.status === 'sending'));
      if (!busy) { clearInterval(POLL); POLL = null; return; }
      try { await reloadCur(); } catch (e) {}
    }, 6000);
  }
  async function receive() {
    const rk = Number(document.getElementById('jgs_rk').value), lb = String(document.getElementById('jgs_lb').value || '').replace(/[,，円\s]/g, '');
    if (![1, 2, 3].includes(rk)) return alert('管理結果を選んでください');
    if (!/^\d+$/.test(lb)) return alert('レオの負担額を数字で入れてください');
    try { await rpc('leo_jgs_receive', { p_ym: CUR.ym, p_child: CUR.child, p_result_kind: rk, p_leo_burden: Number(lb), p_note: document.getElementById('jgs_rn').value || '' }); await reloadCur('受領を登録しました。'); }
    catch (e) { render('登録できませんでした：' + escS(e.message), true); }
  }

  async function openMonth(ym) {
    ym = ym || todayJ().slice(0, 7);
    shell(`<h3>${escS(ym.replace('-', '年'))}月分の上限管理の送信</h3><p>読み込み中…</p>`);
    let S; try { S = await getStatus(ym); } catch (e) { shell(`<h3>送信</h3><p class="jgs-msg jgs-err">${escS(e.message)}</p>`); return; }
    const kids = Object.keys(S).filter(c => S[c].state !== 'none');
    const n = s => kids.filter(c => S[c].state === s).length;
    shell(`<h3>${escS(ym.replace('-', '年'))}月分の上限管理の送信</h3>
      <p>送信可 <b>${n('ready')}</b>人・宛先未登録 ${n('no_email')}人・送信待ち ${n('queued')}人・送信済み ${n('sent')}人・待ち ${n('wait')}人・結果票受領 ${n('received')}人</p>
      <table><tr><th>児童</th><th>管理</th><th>状態</th><th>送り先</th><th></th></tr>${kids.map(c => { const s = S[c];
        return `<tr><td><b>${escS(c)}</b></td><td>${s.pattern === 'A' ? 'レオが管理' : s.pattern === 'B' ? '他社が管理' : escS(s.pattern)}</td><td><span class="jgs-tag jgs-${s.state}">${escS(s.label)}</span></td>
          <td>${s.docs.map(d => escS(d.office_name) + (d.state === 'sent' ? ' ✓' : '')).join('<br>') || '—'}</td>
          <td><button type="button" class="${s.state === 'ready' ? 'jgs-btn' : 'jgs-sub'}" onclick="leoJoganSend.open(${escS(JSON.stringify(c))},'${ym}')">${s.state === 'ready' ? '確かめて送る' : '開く'}</button></td></tr>`; }).join('')}</table>
      <p class="note">「確かめて送る」で宛先・本文・PDFが出ます。送るのはその画面の「この内容で送信」だけです。</p>`);
  }

  // #leo/jogan_list の差し込み口
  async function fillList(ctx) {
    const el = (ctx && ctx.el) || document.getElementById('jg_progress');
    const ym = (ctx && ctx.ym) || (document.getElementById('jg_month_actions') || {}).dataset?.ym;
    if (!ym) return;
    let S; try { S = await getStatus(ym); } catch (e) { return; }
    css();
    document.querySelectorAll('td.jg-send-slot[data-child]').forEach(td => {
      const c = td.dataset.child, s = S[c];
      if (!s || s.state === 'none' || s.state === 'ask') { td.innerHTML = ''; return; }
      const go = s.state === 'ready';
      td.innerHTML = `<button type="button" class="jgs-slot${go ? ' go' : ''}" title="${escS(s.label)}">${go ? '📨 送る' : escS(s.state === 'sent' ? '✓ 送信済み' : s.state === 'received' ? '✓ 受領済み' : s.label)}</button>`;
      td.firstChild.addEventListener('click', () => open(c, ym));
    });
    const box = document.getElementById('jg_month_actions');
    if (box) {
      const ready = Object.values(S).filter(s => s.state === 'ready').length;
      box.innerHTML = `<button type="button" class="jgs-btn" id="jgs_month_btn">📨 ${Number(ym.slice(5))}月分を送る（送信可 ${ready}人）</button>`;
      box.querySelector('button').addEventListener('click', () => openMonth(ym));
    }
    if (/[?&]send(=|&|$)/.test(location.hash) && !document.getElementById('jgs_ov') && !fillList.opened) { fillList.opened = true; openMonth(ym); }
  }
  function refreshList() { if (document.getElementById('jg_progress')) fillList({ ym: (document.getElementById('jg_month_actions') || {}).dataset?.ym }); }
  const prevHook = g.jgOnListRendered;
  g.jgOnListRendered = function (ctx) { if (typeof prevHook === 'function') { try { prevHook(ctx); } catch (e) {} } return fillList(ctx); };

  Object.assign(g.leoJoganSend, { open, openMonth, getStatus, refreshList, close, leoCostsForMonth, leoCost, _send: send, _saveTo: saveTo, _receive: receive, _htmlToPdf: htmlToPdf, _leoCost: leoCost, _cur: () => CUR });
})(typeof window !== 'undefined' ? window : globalThis);
