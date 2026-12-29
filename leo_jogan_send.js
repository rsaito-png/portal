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

  // ===== 他社が管理する児童へ送る前の確認（金額そのものは leoCostKyosei のまま）=====
  // block＝記録を直すまで送れない／check＝日付と理由を見て、人が確かめるまで送れない
  function reviewIssues(child, raw, base, extra, ym, tday) {
    const dayOf = x => String(x || '').slice(0, 10);
    const mine = x => x && x.child === child && dayOf(x.day).slice(0, 7) === ym;
    const N = (raw.nikki || []).filter(mine), JS = (raw.jis || []).filter(mine), FL = (raw.flags || []).filter(mine);
    const kid = (raw.kids || []).find(k => k.name === child) || {};
    const issues = [];
    const add = (day, reason, level, type) => {
      const d = dayOf(day), l = level || 'block';
      if (issues.some(i => i.day === d && i.reason === reason)) return;
      issues.push({ day: d, reason, level: l, type: type || 'record' });
    };
    ((base && base.ask) || []).forEach(w => { const m = /^(\d{4}-\d{2}-\d{2})\s+(.*)$/.exec(w); if (m) add(m[1], m[2], 'block'); else add('', String(w), 'block'); });
    // 開所時間減算は事業所全体の開所時間にかかるもの。レオは事業所全体の減算なし（請求画面と同じ）。
    // この注意は児童個人の利用時間だけを見ているため、他社へ送る金額の確認では止める理由にしない。
    const noSupport = f => !!f && !f.absent_support && !f.kosodate && /^欠席時対応なし[：:]/.test(String(f.absent_note || ''));
    ((base && base.warn) || []).forEach(w => { const m = /^(\d{4}-\d{2}-\d{2})\s+(.*)$/.exec(w); if (/^\d{4}-\d{2}-\d{2} 休業日で6時間未満（開所時間減算は入れていません。確かめてください）$/.test(w)) return;
      if (m) add(m[1], m[2], 'check', 'addon'); else add('', String(w), 'check', 'addon'); });
    const days = [...new Set([...N, ...JS, ...FL].map(x => dayOf(x.day)))].sort();
    const holidays = new Set(((extra && extra.holidays) || []).map(dayOf));
    days.forEach(d => {
      const ns = N.filter(n => dayOf(n.day) === d), js = JS.filter(j => dayOf(j.day) === d);
      const n = ns[0], j = js[js.length - 1], f = FL.find(x => dayOf(x.day) === d) || {};
      if (ns.length > 1) add(d, '同じ日の日誌が複数あります。どの記録で計算するか確かめてください', 'block');
      if (js.length > 1) add(d, '同じ日の実績記録が複数あります', 'block');
      if (!n) {
        if (j) add(d, '実績記録はありますが日誌がありません。この日は金額に入っていません', 'block');
        else if (f.absent_support || f.kosodate) add(d, '加算の印はありますが日誌がありません。この加算は金額に入っていません', 'block', 'addon');
        return;
      }
      if (!j) add(d, '日誌はありますが実績記録がありません', 'block');
      else {
        const expected = n.kind === '欠席' ? '欠席' : '出席';
        if (j.status !== expected) add(d, '日誌（' + n.kind + '）と実績記録（' + (j.status || '未入力') + '）が違います', 'block');
      }
      if (d > tday) add(d, 'まだ来ていない日の記録があります', 'block');
      if (n.service && kid.kind && n.service !== kid.kind) add(d, '日誌のサービス（' + n.service + '）と台帳（' + kid.kind + '）が違います', 'block');
      if (n.kind === '利用') {
        const start = j && j.start_time ? j.start_time : n.start_time;
        if (!String(n.pick_driver || '').trim() || !String(n.drop_driver || '').trim())
          add(d, '送迎の記録が空欄です。空欄の送迎は金額に入っていません', 'check', 'addon');
        if (kid.kind === '放デイ' && !f.holiday) {
          const m = /^(\d{1,2}):(\d{2})/.exec(String(start || '').normalize('NFKC').trim());
          const dow = new Date(d + 'T00:00:00Z').getUTCDay();
          const morning = m && +m[1] < 12;
          if (morning || dow === 0 || dow === 6 || holidays.has(d)) {
            const why = morning ? '午前（' + (+m[1]) + ':' + m[2] + '）に始まっていますが' : (dow === 0 || dow === 6 ? '土日ですが' : '祝日ですが');
            add(d, '放デイで' + why + '、学校休業日の印がありません。学校休業日（507単位）か授業終了後（430単位）か確かめてください', 'check', 'holiday');
          }
        }
        if (f.kosodate) add(d, '子育てサポートの印があります。この計算には入っていないため、金額を確かめてください', 'check', 'addon');
        if (f.absent_support) add(d, '利用の日に欠席時対応の印があります。この欠席時対応は金額に入っていません', 'check', 'addon');
      } else if (n.kind === '欠席') {
        if (!f.absent_support && !noSupport(f)) add(d, '欠席の日ですが、欠席時対応の印がありません。欠席時対応が必要か確かめてください', 'check', 'addon');
        if (f.kosodate) add(d, '欠席の日に子育てサポートの印があります。この計算には入っていません', 'check', 'addon');
      }
    });
    (raw.events || []).forEach(e => {
      const d = dayOf(e.day);
      if (d.slice(0, 7) !== ym || d > tday) return;
      if (e.title === 'カレンダーで削除' || e.note === 'カレンダーで削除') return;
      const names = e.kids && e.kids.length ? e.kids : (e.child ? [e.child] : []);
      if (!names.includes(child) && e.child !== child) return;
      if ((raw.events || []).some(x => dayOf(x.day) === d && x.kind === '休所' && x.title !== 'カレンダーで削除' && x.note !== 'カレンダーで削除')) return;
      if (N.some(n => dayOf(n.day) === d) || JS.some(j => dayOf(j.day) === d)) return;
      if (e.kind === '利用') add(d, 'カレンダーに利用の予定がありますが、日誌も実績記録もありません', 'check', 'record');
      if (e.kind === '休み') {
        const t = String(e.title || ''), note = String(e.note || '');
        if (t === 'キャンセル' || /区分[:：]キャンセル/.test(note)) return;
        if (FL.some(f => dayOf(f.day) === d && noSupport(f))) return;
        add(d, 'カレンダーでは休みですが、日誌も実績記録もありません。欠席時対応が必要か確かめてください', 'check', 'addon');
      }
    });
    ((extra && extra.parents) || []).filter(p => p.child === child).forEach(p => {
      const comment = String(p.comment || '').trim();
      if (mealOnlyComment(comment)) return;
      const reason = '保護者から実績に相違があるとの返事があります' + (comment ? '：' + comment : '');
      const found = [];
      const re = /(\d{1,2})\s*[\/月]\s*(\d{1,2})/g;
      let m;
      while ((m = re.exec(comment.normalize('NFKC')))) {
        if (+m[1] === +ym.slice(5, 7) && +m[2] >= 1 && +m[2] <= 31) found.push(ym + '-' + String(+m[2]).padStart(2, '0'));
      }
      if (found.length) [...new Set(found)].forEach(d => add(d, reason, 'check', 'parent'));
      else add('', reason, 'check', 'parent');
    });
    if ((!base || base.cost == null) && !issues.some(i => i.level === 'block'))
      add('', (base && base.how) || 'この月の日誌・実績がありません', 'block');
    issues.sort((x, y) => (x.day || '').localeCompare(y.day || ''));
    return issues;
  }
  // 保護者の指摘が、お昼代・おやつ代だけの場合（実費であり、総費用額には入らない）
  function mealOnlyComment(comment) {
    const t = String(comment || '').normalize('NFKC').trim();
    if (!t) return false;
    const m = t.match(/^([\d\s/月日、,とおよび・]+)?(?:の)?(?:お昼代|昼代|昼食代|おやつ代|給食代)(?:が|は)?(?:入っていません|入ってないです|抜けています|漏れています|計上されていません)[。.!！]?$/);
    return !!m;
  }
  function mealNotices(child, extra) {
    return ((extra && extra.parents) || []).filter(p => p.child === child && mealOnlyComment(p.comment))
      .map(p => '参考：保護者から「' + String(p.comment).trim() + '」との連絡があります。実費の内容のため、総費用額には影響しません。');
  }
  function issueKey(i) { return [i.level, i.day, i.reason].join('|'); }

  const api = { reviewIssues, maskName, fileHead, rLabel, mailFor, fileName, ichiranHtml, kekkaHtml, childStatus, LABEL, TEST_TO, IC };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  g.leoJoganSend = Object.assign(g.leoJoganSend || {}, api);
  if (typeof document === 'undefined') return;

  // ===== ここから画面 =====
  const db = (path, opt, retried) => demoMode() ? Promise.resolve().then(() => demoDb(path, opt)) : sb(path, opt, retried);
  const rpc = (fn, body) => db('rpc/' + fn, { method: 'POST', body: JSON.stringify(body) });
  const fmtAt = t => t ? new Date(t).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
  const isTripL = d => !!d && !/送迎なし|保護者|なし/.test(d);
  const todayJ = () => (typeof today === 'function' ? today() : new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' }));
  let D = {}, CUR = null, POLL = null;
  // 見本モード：架空のデータだけ。保存も送信もしない
  const demoMode = () => typeof DEMO !== 'undefined' && !!DEMO;
  let DEMO_DB = null;
  function demoDb(path, opt) {
    if (!DEMO_DB) {
      const t = todayJ(), cur = t.slice(0, 7);
      const [y, m] = cur.split('-').map(Number);
      const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
      DEMO_DB = { cur, prev, kids: [
        { name: '見本 一郎', kind: '児発', jukyusha_no: '0000000001', city_no: '000000', cap_monthly: 4600 },
        { name: '見本 二郎', kind: '放デイ', jukyusha_no: '0000000002', city_no: '000000', cap_monthly: 4600 },
        { name: '見本 三郎', kind: '放デイ', jukyusha_no: '0000000003', city_no: '000000', cap_monthly: 4600 },
        { name: '見本 四郎', kind: '児発', jukyusha_no: '0000000004', city_no: '000000', cap_monthly: 4600 }
      ], nikki: [], jis: [], flags: [], events: [], kanri: [] };
      DEMO_DB.kids.forEach((k, i) => {
        DEMO_DB.kanri.push({ child: k.name, pattern: 'B', active: true, sort_no: i, kanri_office_name: '見本事業所' + ['A', 'B', 'C', 'D'][i], kanri_office_no: '000000000' + i, partner_email: 'demo' + (i + 1) + '@example.com' });
        [prev, cur].forEach(ym => {
          const wd = [];
          for (let n = 1; n <= 28; n++) {
            const ds = ym + '-' + String(n).padStart(2, '0'), dow = new Date(ds + 'T00:00:00Z').getUTCDay();
            if (dow !== 0 && dow !== 6) wd.push(String(n).padStart(2, '0'));
          }
          const rows = k.kind === '児発'
            ? [[wd[0], '利用', '10:00', '14:00', '職員X', '職員Y'], [wd[1], '欠席', '', '', '', '']]
            : [[wd[0], '利用', '15:00', '17:00', '保護者', '職員Y'], [wd[1], '利用', i === 1 ? '11:00' : '15:00', '17:00', '職員X', '職員Y']];
          rows.forEach((r, ri) => {
            const day = ym + '-' + r[0];
            if (day > t) return;
            DEMO_DB.nikki.push({ day, child: k.name, kind: r[1], service: k.kind, start_time: r[2], end_time: r[3], pick_driver: r[4], drop_driver: r[5], row_no: ri });
            DEMO_DB.jis.push({ day, child: k.name, status: r[1] === '欠席' ? '欠席' : '出席', start_time: r[2], end_time: r[3] });
            if (r[1] === '欠席') DEMO_DB.flags.push({ day, child: k.name, holiday: false, absent_support: true, kosodate: false });
          });
          const d4 = ym + '-' + wd[2];
          if (d4 <= t && i === 2) {
            DEMO_DB.nikki.push({ day: d4, child: k.name, kind: '利用', service: k.kind, start_time: '', end_time: '', pick_driver: '職員X', drop_driver: '職員Y', row_no: 3 });
            DEMO_DB.jis.push({ day: d4, child: k.name, status: '出席', start_time: '', end_time: '' });
          }
          const d5 = ym + '-' + wd[3];
          if (d5 <= t && i === 3) DEMO_DB.events.push({ day: d5, kind: '休み', child: k.name, kids: [], title: '休み', note: null });
        });
      });
    }
    const o = opt || {};
    if (path === 'rpc/leo_jgs_review') {
      const ym = JSON.parse(o.body || '{}').p_ym;
      return { confirmed: ym < DEMO_DB.cur, holidays: [], parents: [] };
    }
    const [table, qs] = path.split('?');
    const p = new URLSearchParams(qs || '');
    if (table === 'leo_day_flags' && o.method === 'POST') {
      const row = JSON.parse(o.body);
      const f = DEMO_DB.flags.find(x => x.day === row.day && x.child === row.child);
      if (f) Object.assign(f, row); else DEMO_DB.flags.push(row);
      return null;
    }
    if (o.method && o.method !== 'GET') throw new Error('見本モードでは保存・送信しません');
    const map = { leo_children: DEMO_DB.kids, leo_jg_kanri: DEMO_DB.kanri, leo_nikki: DEMO_DB.nikki, leo_jisseki: DEMO_DB.jis, leo_day_flags: DEMO_DB.flags, leo_events: DEMO_DB.events };
    let rows = (map[table] || []).slice();
    p.forEach((v, k) => {
      if (k === 'day' || k === 'child') {
        const i = v.indexOf('.'), op = v.slice(0, i), val = v.slice(i + 1);
        rows = rows.filter(r => op === 'gte' ? r[k] >= val : op === 'lte' ? r[k] <= val : op === 'eq' ? r[k] === val : true);
      }
    });
    return JSON.parse(JSON.stringify(rows));
  }



  async function load(ym) {
    const [kanri, months, results, sends, offices, kids, infos] = await Promise.all([
      db('leo_jg_kanri?order=sort_no,child'),
      db(`leo_jg_kanri_month?ym=eq.${ym}`),
      db(`leo_jg_result?ym=eq.${ym}&is_test=eq.false&order=version`),
      db(`leo_jg_send?ym=eq.${ym}&order=id&select=id,ym,child,doc_kind,doc_version,office_id,office_name,office_no,to_email,subject,filename,is_test,status,source,error,queued_by_name,queued_at,sent_at,created_at`),
      db('leo_jg_office?is_test=eq.false&order=sort_no,id'),
      db('leo_children?select=name,jukyusha_no,city_no,cap_monthly,mushouka,kind'),
      db('leo_child_info?select=name,guardian_name').catch(() => [])]);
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
        db(`leo_nikki?day=gte.${a}&day=lte.${b}&kind=in.(利用,欠席)&order=day,row_no&select=day,child,kind,service,start_time,end_time,pick_driver,drop_driver`),
        db(`leo_day_flags?day=gte.${a}&day=lte.${b}&select=day,child,holiday,absent_support,absent_note,kosodate`),
        db(`leo_jisseki?day=gte.${a}&day=lte.${b}&select=day,child,status,start_time,end_time`),
        db('leo_children')]);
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
      Object.defineProperty(out, '__raw', { value: { nikki: nikki || [], jis: jis || [], flags: flags || [], kids: kids || [] }, enumerable: false });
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

  // 月の確定と、他社へ送る児童ごとの要確認事項。読めなかったときは送らせない。
  const REVIEWS = {};
  function reviewMonth(ym, force) {
    if (!force && REVIEWS[ym] && Date.now() - REVIEWS[ym].at < 20000) return REVIEWS[ym].p;
    const p = (async () => {
      const [y, m] = ym.split('-').map(Number), last = new Date(y, m, 0).getDate();
      const a = ym + '-01', b = ym + '-' + last;
      const [costs, extra, events] = await Promise.all([
        leoCostsForMonth(ym, !!force),
        rpc('leo_jgs_review', { p_ym: ym }),
        db('leo_events?day=gte.' + a + '&day=lte.' + b + '&kind=in.(利用,休み,休所)&order=day,id&select=day,kind,child,kids,title,note')
      ]);
      const raw = Object.assign({}, costs.__raw || {}, { events: events || [] });
      if (!extra || typeof extra.confirmed !== 'boolean') throw new Error('実績の確定状況を読めませんでした');
      const children = {};
      return { ym, costs, confirmed: extra.confirmed, ended: ym < todayJ().slice(0, 7), child(child) {
        if (children[child]) return children[child];
        const base = costs[child] || { cost: null, how: 'この月の日誌・実績がありません', warn: [], ask: [], c: null };
        let issues;
        if (ym >= '2026-11') issues = reviewIssues(child, raw, base, extra, ym, todayJ());
        else {
          issues = [
            ...(base.ask || []).map(w => ({ day: '', reason: w, level: 'block', type: 'record' })),
            ...(base.warn || []).map(w => ({ day: '', reason: w, level: 'check', type: 'addon' }))
          ];
          if (base.cost == null) issues.push({ day: '', reason: base.how || 'この月の日誌・実績がありません', level: 'block', type: 'record' });
        }
        const only = arr => (arr || []).filter(x => x.child === child);
        const signature = JSON.stringify({ cost: base.cost, issues, nikki: only(raw.nikki), jis: only(raw.jis), flags: only(raw.flags) });
        children[child] = { ym, child, base, issues, notices: mealNotices(child, extra), confirmed: extra.confirmed, ended: ym < todayJ().slice(0, 7), signature };
        return children[child];
      } };
    })();
    REVIEWS[ym] = { at: Date.now(), p };
    p.catch(() => { delete REVIEWS[ym]; });
    return p;
  }
  function dayText(d) { return d ? (+d.slice(5, 7)) + '/' + (+d.slice(8, 10)) : ''; }
  function issueHtml(ym, child, i, idx, checks) {
    const addon = i.type === 'holiday' || i.type === 'addon';
    const href = i.type === 'parent' ? '#leo/kakunin' : addon ? '#leo/shirushi?month=' + encodeURIComponent(ym) + '&day=' + encodeURIComponent(i.day) + '&child=' + encodeURIComponent(child) :
      i.day ? '#leo/nikki?day=' + encodeURIComponent(i.day) : '#leo/check';
    const label = i.type === 'parent' ? '保護者の確認を開く' : addon ? '請求の印を開く' : '日誌を開く';
    let h = '<b>' + (i.level === 'block' ? '記録の修正が必要' : '要確認') + (i.day ? '　' + dayText(i.day) : '') + '</b>　' + escS(i.reason) +
      '　<a href="' + escS(href) + '" onclick="leoJoganSend._leave()">' + label + '</a>';
    if (checks && i.level === 'check') {
      if (i.type === 'holiday') h += '<div><button type="button" class="jgs-sub" onclick="leoJoganSend._setHoliday(' + idx + ')">学校休業日にして計算し直す</button></div>';
      h += '<label class="jgs-check"><input type="checkbox" data-jgs-check="' + idx + '" onchange="leoJoganSend._check(' + idx + ',this.checked)"' +
        ((CUR.checked || {})[issueKey(i)] ? ' checked' : '') + '> ' + (i.type === 'holiday' ? '学校休業日ではありません。授業終了後の単位で計算してよいと確認しました' : '確認しました。今の記録と計算に漏れはありません') + '</label>';
    }
    return h;
  }
  function issuesHtml(v, checks) {
    if (!v || !v.issues.length) return '';
    return '<div class="jgs-issues"><ul>' + v.issues.map((i, idx) => '<li>' + issueHtml(v.ym, v.child, i, idx, checks) + '</li>').join('') + '</ul></div>';
  }
  function leave() {
    if (POLL) { clearInterval(POLL); POLL = null; }
    const o = document.getElementById('jgs_ov'); if (o) o.remove();
    CUR = null;
  }
  function pendingChecks(v) { return (v.issues || []).filter(i => i.level === 'check' && !((CUR && CUR.checked) || {})[issueKey(i)]); }
  function checkIssue(idx, on) {
    if (!CUR || !CUR.review) return;
    const i = CUR.review.issues[idx]; if (!i) return;
    CUR.checked = CUR.checked || {};
    CUR.checked[issueKey(i)] = !!on;
    CUR.docs.forEach((d, n) => {
      const btn = document.getElementById('jgs_send_' + n);
      if (btn && d.state !== 'sent' && d.state !== 'queued') btn.disabled = !d.to_email || pendingChecks(CUR.review).length > 0 || !!CUR.busy;
    });
  }
  async function setHoliday(idx) {
    if (!CUR || !CUR.review || CUR.busy) return;
    const v = CUR.review, i = v.issues[idx]; if (!i || i.type !== 'holiday') return;
    const manual = CUR.manualFinal;
    CUR.busy = true;
    try {
      await db('leo_day_flags?on_conflict=day,child', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ day: i.day, child: v.child, holiday: true }) });
      delete COSTS[v.ym]; delete REVIEWS[v.ym];
      await open(v.child, v.ym, manual);
    } catch (e) { if (CUR) CUR.busy = false; alert('学校休業日を保存できませんでした：' + e.message); }
  }

  function css() {
    if (document.getElementById('jgs_css')) return;
    const s = document.createElement('style'); s.id = 'jgs_css';
    s.textContent = `.jgs-ov{position:fixed;inset:0;background:rgba(20,20,20,.45);z-index:9000;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px 10px}
      .jgs-box{background:#fff;border-radius:12px;max-width:1100px;width:100%;padding:16px 18px;box-shadow:0 8px 30px rgba(0,0,0,.25);font-size:16px;line-height:1.55}
      .jgs-box h3{margin:0 0 8px}.jgs-x{float:right;font-size:15px;color:#1c241e;white-space:nowrap}.jgs-doc{border:1px solid #d6d3cc;border-radius:10px;padding:12px;margin:12px 0;background:#faf8f4}
      .jgs-grid{display:grid;grid-template-columns:minmax(260px,1fr) minmax(300px,1.2fr);gap:14px}@media(max-width:820px){.jgs-grid{grid-template-columns:1fr}}
      .jgs-prev{width:100%;border:1px solid #bbb;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.15)}.jgs-doc pre{white-space:pre-wrap;background:#fff;border:1px solid #ddd;border-radius:6px;padding:8px;margin:4px 0;font-size:15px}
      .jgs-doc input{width:100%;max-width:26em}.jgs-tag{display:inline-block;padding:1px 9px;border-radius:999px;font-size:13px;font-weight:bold;border:1px solid currentColor}
      .jgs-ready{color:#166534}.jgs-sent{color:#1e3a8a}.jgs-queued{color:#9a3412}.jgs-no_email,.jgs-failed{color:#b91c1c}.jgs-wait,.jgs-none,.jgs-ask,.jgs-received{color:#52525b}
      .jgs-btn{font-size:16px;padding:8px 16px;border-radius:8px;border:0;background:#16a34a;color:#fff;font-weight:bold;cursor:pointer}.jgs-btn[disabled]{background:#9ca3af;cursor:not-allowed}
      .jgs-sub{font-size:14px;padding:6px 10px;border-radius:8px;border:1px solid #888;background:#fff;color:#1c241e;cursor:pointer}
      .jgs-box table{border-collapse:collapse;width:100%}.jgs-box th,.jgs-box td{border-bottom:1px solid #e5e7eb;padding:6px 8px;text-align:left;vertical-align:top}
      .jgs-msg{margin:8px 0;padding:8px 10px;border-radius:8px;background:#dcefe4}.jgs-pending{background:#fff4df;color:#7c3d00}.jgs-issues{margin:8px 0;padding:8px 10px;background:#fff4e5;border:1px solid #efd2ac;border-radius:8px;font-size:14px;overflow-wrap:anywhere}.jgs-issues ul{margin:0;padding-left:20px}.jgs-issues li+li{margin-top:8px}.jgs-check{display:flex;align-items:flex-start;margin-top:5px;line-height:1.5}.jgs-box .jgs-issues input[type=checkbox]{width:auto;flex:none;margin:4px 8px 0 0}@media(max-width:820px){.jgs-grid{grid-template-columns:minmax(0,1fr)}.jgs-box{padding:12px}.jgs-box input{max-width:100%;box-sizing:border-box}}.jgs-err{background:#fde2e1}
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

  async function open(child, ym, manualFinal) {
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
        const k = kidOf(child), R = await reviewMonth(ym, true), v = R.child(child), c = v.base, d0 = st.docs[0];
        CUR.review = v;
        CUR.manualFinal = manualFinal === true && v.ended;
        const blocked = v.issues.some(i => i.level === 'block') || c.cost == null;
        const unconfirmed = !v.confirmed && !CUR.manualFinal;
        if (blocked || unconfirmed) {
          let h = head;
          if (unconfirmed) h += '<div class="jgs-msg jgs-pending"><b>実績未確定</b><br>実績が確定すると、当月の記録から計算した総費用額が表示されます。</div>';
          else h += '<div class="jgs-msg jgs-err"><b>記録に欠けや食い違いがあるため、まだ送れません。</b></div>';
          h += '<p>送り先：' + escS(d0.office_name || '') + '<br>' + escS(d0.to_email || '宛先未登録') + '</p>';
          h += issuesHtml(v, false);
          h += (v.notices || []).map(n => '<p class="note">' + escS(n) + '</p>').join('');
          h += v.issues.map((i, idx) => i.type === 'holiday' ? '<p><button type="button" class="jgs-sub" onclick="leoJoganSend._setHoliday(' + idx + ')">' + dayText(i.day) + ' を学校休業日にして計算し直す</button></p>' : '').join('');
          if (unconfirmed && v.ended && !blocked)
            h += '<div class="jgs-doc"><p>月全体の確定を待たずに、この児童だけ送る場合は、この児童の当月の日誌・実績・加算がすべて確定していることを確かめてください。</p><button type="button" class="jgs-sub" onclick="leoJoganSend._manualFinal()">この児童の実績は確定済み（PDFを作る）</button></div>';
          h += '<p><button type="button" class="jgs-sub" onclick="leoJoganSend._reopen()">記録を読み直す</button></p>';
          if (['sent', 'queued', 'received'].includes(st.state)) h += receiveHtml();
          shell(h + '<h4>送信の記録</h4>' + historyHtml(child));
          return;
        }
        if (!k.city_no || !k.jukyusha_no) throw new Error('児童台帳に市町村番号または受給者証番号がありません');
        if (c.cost > 999999) throw new Error('総費用額が様式の桁を超えています');
        CUR.cost = c;
        CUR.checked = {};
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
        <p style="margin:10px 0"><button type="button" class="jgs-btn" id="jgs_send_${i}" onclick="leoJoganSend._send(${i},false)" ${done || q || !d.to_email || (d.kind === 'ichiran' && CUR.review && pendingChecks(CUR.review).length) ? 'disabled' : ''}>${done ? '送信済み' : q ? '送信待ち' : 'この内容で送信'}</button>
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
    const extra = st.pattern === 'B' && c ? `<p class="note">レオの総費用額 <b>${Number(c.cost).toLocaleString()}円</b>（当月の日誌・実績から：${escS(c.how)}）。利用者負担額の欄は空欄です（管理事業所が決めます）。</p>${CUR.review ? (CUR.review.notices || []).map(n => '<p class="note">' + escS(n) + '</p>').join('') : ''}${CUR.review && CUR.review.issues.length ? '<p><b>次の項目を確かめてください。すべて確認すると送信できます。</b></p>' + issuesHtml(CUR.review, true) : ''}`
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
      if (d.kind === 'kekka') { if (!d.office_id) throw new Error('事業所マスタにない事業所です（上限管理の「他事業所」で登録してください）'); await db(`leo_jg_office?id=eq.${d.office_id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ contact_email: v || null }) }); }
      else await db(`leo_jg_kanri?child=eq.${encodeURIComponent(CUR.child)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ partner_email: v || null }) });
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
    if (demoMode()) return alert('見本モードでは送信しません');
    if (CUR.busy) return;
    if (!CUR.pdf) return alert('PDFがありません。画面を開き直してください');
    const cur = CUR;
    if (!confirm(q)) return;
    if (CUR !== cur || cur.busy) return;
    cur.busy = true;
    const btn = document.getElementById('jgs_send_' + i); if (btn) { btn.disabled = true; btn.textContent = '送信中…'; }
    try {
      if (d.kind === 'ichiran') {
        if (!cur.review) throw new Error('記録を読み直してから送ってください');
        const fresh = (await reviewMonth(cur.ym, true)).child(cur.child);
        if (!fresh.confirmed && !(cur.manualFinal && fresh.ended)) throw new Error('実績未確定のため送れません');
        if (fresh.issues.some(x => x.level === 'block')) throw new Error('記録に欠けや食い違いがあるため送れません。画面を開き直してください');
        if (fresh.signature !== cur.review.signature) throw new Error('PDFを作ったあとに記録が変わりました。画面を開き直して確かめてください');
        if (pendingChecks(fresh).length) throw new Error('要確認の項目を確かめてください');
        if (!test) {
          const ks = await db('leo_jg_kanri?child=eq.' + encodeURIComponent(cur.child)) || [];
          const k = ks[0];
          if (!k || k.pattern !== 'B' || k.active === false || k.partner_email !== to ||
              (k.kanri_office_no || null) !== (d.office_no || null) || k.kanri_office_name !== d.office_name)
            throw new Error('管理事業所または宛先が変わりました。画面を開き直してください');
        }
        const kids = await db('leo_children?name=eq.' + encodeURIComponent(cur.child) + '&select=name,jukyusha_no,city_no,kind') || [];
        const kid = kids[0] || {}, pl = cur.payload || {};
        if (kid.city_no !== pl.city_no || kid.jukyusha_no !== pl.jukyusha_no || kid.kind !== pl.service)
          throw new Error('児童台帳の内容が変わりました。画面を開き直してください');
        cur.payload = Object.assign({}, pl, { checked: fresh.issues.map(x => ((x.day ? x.day + ' ' : '') + x.reason)), confirmed_by_sender: !fresh.confirmed });
      }
      const id = await rpc('leo_jgs_prepare', { p_ym: cur.ym, p_child: cur.child, p_doc_kind: d.kind, p_doc_version: d.version || 1, p_result_id: (cur.payload && cur.payload.result_id) || null,
        p_office_id: d.office_id || null, p_office_name: d.office_name, p_office_no: d.office_no || null, p_to: to, p_subject: d.subject, p_body: d.body, p_filename: d.filename,
        p_payload: cur.payload || null, p_pdf_b64: cur.pdf.b64, p_is_test: !!test });
      await rpc('leo_jgs_send', { p_id: id });
      await reloadCur(test ? `テスト送信を受け付けました（${TEST_TO} 宛）。1〜2分で届きます。` : `${escS(d.office_name)}への送信を受け付けました。送信係が rsaito@ から送ります（1〜2分）。下の記録が「送信済み」になれば完了です。`);
      watch();
    } catch (e) { cur.busy = false; if (CUR === cur) await reloadCur('送れませんでした：' + escS(e.message), true); }
    finally { cur.busy = false; }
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
    let R = null;
    try { R = await reviewMonth(ym, true); } catch (e) { shell('<h3>送信</h3><p class="jgs-msg jgs-err">読めませんでした：' + escS(e.message) + '</p>'); return; }
    Object.keys(S).forEach(c => {
      const x = S[c];
      if (x.pattern !== 'B' || x.state !== 'ready') return;
      const v = R.child(c);
      if (!v.confirmed) { x.state = 'wait'; x.label = '実績未確定'; }
      else if (v.issues.length) { x.state = 'ask'; x.label = '要確認'; }
    });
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

  Object.assign(g.leoJoganSend, { reviewMonth, _leave: leave, _check: checkIssue, _setHoliday: setHoliday,
    _reopen: () => { if (CUR) return open(CUR.child, CUR.ym); },
    _manualFinal: () => { if (CUR && CUR.review && CUR.review.ended && confirm('この児童の当月の日誌・実績・加算が確定していることを確認しましたか？')) return open(CUR.child, CUR.ym, true); },
    demoDb: (path, opt) => demoMode() ? Promise.resolve().then(() => demoDb(path, opt)) : Promise.reject(new Error('見本モードではありません')),
    open, openMonth, getStatus, refreshList, close, leoCostsForMonth, leoCost, _send: send, _saveTo: saveTo, _receive: receive, _htmlToPdf: htmlToPdf, _leoCost: leoCost, _cur: () => CUR });
})(typeof window !== 'undefined' ? window : globalThis);
