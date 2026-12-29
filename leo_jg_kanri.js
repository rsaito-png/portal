// レオ 上限管理の一覧（#leo/jogan_list）
// 児童ごとに、上限管理はどこがやっているかを一目で見る・手で直す。メールは送らない。
// 送信ボタンの差し込み口（leo_jogan_send.js 用。こちらでは送らない）:
//   #jg_progress（進み具合） / #jg_month_actions（月まとめの送信。data-ym）
//   td.jg-send-slot / id=jg_send_*（行ごとの空セル。data-child, data-pattern, data-ym）
//   window.jgOnListRendered({ ym, rows, el }) 一覧描画の直後
(function (g) {
  const PATTERNS = {
    unknown: { key: 'unknown', label: '要確認', group: '要確認', action: '管理先がまだ分かっていません。確かめてから直してください。', order: 0, bg: '#fff4e5', border: '#d97706', fg: '#9a3412' },
    A: { key: 'A', label: 'パターンA', group: 'レオが管理', action: 'レオが管理：他事業所の金額を集めて結果票を送る', order: 1, bg: '#e8f6ee', border: '#16a34a', fg: '#166534' },
    B: { key: 'B', label: 'パターンB', group: '他社が管理', action: '他社が管理：レオの金額を送り、結果票を待つ', order: 2, bg: '#e8eefc', border: '#2563eb', fg: '#1e3a8a' },
    none: { key: 'none', label: '管理なし', group: '管理なし', action: '上限管理の手続きは不要です', order: 3, bg: '#f4f4f5', border: '#a1a1aa', fg: '#3f3f46' }
  };

  function patternOf(v) { return PATTERNS[v] || PATTERNS.unknown; }
  function yenCap(n, mushouka) {
    if (mushouka) return '無償化';
    if (n == null || n === '') return '—';
    return String(Math.round(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '円';
  }
  function formatOffice(pattern, name, no) {
    if (pattern === 'unknown') return '要確認';
    if (pattern === 'none') return '—';
    const n = String(name || '').trim(), o = String(no || '').trim();
    if (!n && !o) return pattern === 'A' ? 'レオ（2450201047）' : '—';
    if (n && o) return n + '（' + o + '）';
    return n || o;
  }
  function currentChildren(kids, infos) {
    const left = new Set((infos || []).filter(i => i.left_on).map(i => i.name));
    return (kids || []).filter(k => !left.has(k.name));
  }
  function latestByChild(rows, childKey) {
    const map = {};
    (rows || []).forEach(r => {
      const k = r[childKey];
      if (!map[k] || (r.version || 0) >= (map[k].version || 0)) map[k] = r;
    });
    return map;
  }
  const ocActiveIn = (c, ym) => !!c && c.active !== false && (!ym || ((!c.from_ym || c.from_ym <= ym) && (!c.to_ym || c.to_ym >= ym)));
  function ukeBits(child, uke, ym) {
    if (!uke) return [];
    const offices = (uke.offices || []).filter(o => o && !o.is_test);
    const byId = {};
    offices.forEach(o => { byId[o.id] = o; });
    const ocs = (uke.ocs || []).filter(c => ocActiveIn(c, ym || uke.ym) && c.child === child && byId[c.office_id]);
    const bits = [];
    ocs.forEach(oc => {
      const o = byId[oc.office_id];
      const flag = (uke.flags || []).find(f => f.oc_id === oc.id && !f.resolved_at);
      const rows = (uke.subs || []).filter(s => s.office_id === oc.office_id)
        .map(s => ({ s, row: (s.leo_jg_sub_row || []).find(r => r.oc_id === oc.id || r.child === child) }))
        .filter(x => x.row);
      rows.sort((a, b) => (a.s.version || 0) - (b.s.version || 0));
      const last = rows[rows.length - 1];
      if (flag) bits.push(o.name + '：利用者ではないと申告（確認待ち）');
      else if (last && last.row.total_yen != null) bits.push(o.name + '：総費用到着（第' + (last.s.version || 1) + '版）');
      else bits.push(o.name + '：未着');
    });
    const res = latestByChild((uke.results || []).filter(r => !r.is_test), 'child')[child];
    if (res && res.result_kind) bits.push((res.provisional ? '見込みの結果票' : '結果票') + '【' + res.result_kind + '】');
    return bits;
  }
  function monthBits(m) {
    if (!m) return [];
    const bits = [];
    if (m.result_kind) bits.push('管理結果【' + m.result_kind + '】');
    if (m.status) bits.push(m.status);
    if (m.note) bits.push(m.note);
    return bits;
  }
  function mergeStatus(pattern, child, month, uke, ym) {
    const a = monthBits(month);
    const b = (pattern === 'A') ? ukeBits(child, uke, ym || (uke && uke.ym)) : [];
    const seen = new Set();
    const out = [];
    a.concat(b).forEach(s => {
      const t = String(s || '').trim();
      if (t && !seen.has(t)) { seen.add(t); out.push(t); }
    });
    return out.length ? out.join(' ／ ') : '—';
  }
  function ymNext(ym) {
    const [y, m] = String(ym || '').split('-').map(Number);
    const d = new Date(y, m, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }
  function deadlines(ym) {
    const n = ymNext(ym);
    return { due6: n + '-06', due10: n + '-10', due6s: n.replace('-', '年') + '月6日', due10s: n.replace('-', '年') + '月10日' };
  }
  function isLate(day) {
    const t = (typeof today === 'function' ? today() : new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' }));
    return t > day;
  }
  function sendSlotId(name) { return 'jg_send_' + encodeURIComponent(String(name || '')).replace(/%/g, '_'); }
  // ひと目用の状態。パターンA＝レオ管理、B＝他社管理、none＝手続き不要
  function progressState(row, uke, amounts, links, ym) {
    const dl = deadlines(ym);
    if (row.pattern === 'none') return { key: 'none', label: '手続き不要', done: null, cls: 'none' };
    if (row.pattern === 'unknown') return { key: 'ask', label: '要確認', done: false, cls: 'ask' };
    if (row.pattern === 'B') {
      const month = row.month || {};
      const st = String(month.status || '');
      if (/利用なし|手続き不要/.test(st)) return { key: 'none', label: '当月不要', done: null, cls: 'none' };
      if (month.result_kind || /結果票受領|管理結果/.test(st)) return { key: 'ready', label: '結果票受領', done: true, cls: 'ok' };
      const a = amounts && amounts[row.name];
      if ((a && a.total_yen != null) || /一覧表/.test(st)) return { key: 'ready', label: '金額入力済み', done: true, cls: 'ok' };
      return { key: 'todo', label: '金額未入力', done: false, cls: isLate(dl.due6) ? 'late' : 'wait' };
    }
    const offices = ((uke && uke.offices) || []).filter(o => o && !o.is_test);
    const byId = {}; offices.forEach(o => { byId[o.id] = o; });
    const ocs = ((uke && uke.ocs) || []).filter(c => ocActiveIn(c, ym || (uke && uke.ym)) && c.child === row.name && byId[c.office_id]);
    const flags = ((uke && uke.flags) || []).filter(f => !f.resolved_at && ocs.some(c => c.id === f.oc_id));
    if (flags.length) return { key: 'flag', label: '要確認（先方の申告）', done: false, cls: 'ask' };
    const results = ((uke && uke.results) || []).filter(r => r.child === row.name && !r.is_test);
    const res = results.sort((a, b) => (a.version || 0) - (b.version || 0)).pop();
    let arrived = 0, pending = 0;
    ocs.forEach(oc => {
      const hit = ((uke && uke.subs) || []).some(s => s.office_id === oc.office_id && (s.leo_jg_sub_row || []).some(r => (r.oc_id === oc.id || r.child === row.name) && r.total_yen != null));
      if (hit) arrived++; else pending++;
    });
    const issued = ocs.some(oc => (links || []).some(l => l.office_id === oc.office_id && !l.revoked_at));
    if (res && res.result_kind && !pending) return { key: 'ready', label: '確定（国保連へ出せる）', done: true, cls: 'ok' };
    if (res && res.result_kind && pending) return { key: 'part', label: '一部確定・未着あり', done: false, cls: 'warn' };
    if (arrived && pending) return { key: 'part', label: '一部受領', done: false, cls: 'warn' };
    if (arrived) return { key: 'got', label: '受領（結果票待ち）', done: false, cls: 'got' };
    if (issued || ocs.length) return { key: isLate(dl.due6) ? 'late' : 'wait', label: isLate(dl.due6) ? '未着' : '依頼中', done: false, cls: isLate(dl.due6) ? 'late' : 'wait' };
    return { key: 'todo', label: '未着手', done: false, cls: 'wait' };
  }
  function attachProgress(rows, uke, amounts, links, ym) {
    return (rows || []).map(r => Object.assign({}, r, { st: progressState(r, uke, amounts, links, ym) }));
  }
  function progressBannerHtml(ym, rows) {
    const dl = deadlines(ym);
    const work = (rows || []).filter(r => r.st && r.st.done !== null);
    const done = work.filter(r => r.st.done).length, all = work.length, pct = all ? Math.round(done * 100 / all) : 0;
    const [y, m] = ym.split('-').map(Number);
    return `<div class="jgb" id="jg_progress">
      <h4>${y}年${m}月分の進み具合</h4>
      <p class="sum">全体 ${all}件中 ${done}件完了（${pct}%）</p>
      <div class="bar" aria-label="進み具合"><i style="width:${pct}%"></i></div>
      <p class="dues">上限管理の目安：<b class="${isLate(dl.due6) ? 'late' : ''}">${dl.due6s}</b>　／　国保連の締め切り：<b class="${isLate(dl.due10) ? 'late' : ''}">${dl.due10s}</b></p>
      <div id="jg_month_actions" class="jg-month-actions" data-ym="${ym}"></div>
    </div>`;
  }

  function buildRows(kids, infos, kanri, months, uke) {
    const kmap = {};
    (kanri || []).forEach(r => { kmap[r.child] = r; });
    const mmap = {};
    (months || []).forEach(r => { mmap[r.child] = r; });
    const infoMap = {};
    (infos || []).forEach(i => { infoMap[i.name] = i; });
    return currentChildren(kids, infos).map(c => {
      const k = kmap[c.name];
      const pattern = k ? k.pattern : 'unknown';
      const row = {
        name: c.name,
        jukyusha_no: c.jukyusha_no || '',
        cap_monthly: c.cap_monthly,
        mushouka: !!c.mushouka,
        kind: c.kind || '',
        sort_order: (infoMap[c.name] && infoMap[c.name].sort_order) || 999,
        pattern,
        kanri_office_name: k ? k.kanri_office_name : null,
        kanri_office_no: k ? k.kanri_office_no : null,
        other_offices: k ? k.other_offices : null,
        partner_email: k ? k.partner_email : null,
        note: k ? k.note : (k ? null : '一覧にまだ行がありません。管理先を確かめて追加してください。'),
        sort_no: k && k.sort_no != null ? k.sort_no : ((infoMap[c.name] && infoMap[c.name].sort_order) || 999),
        active: k ? k.active !== false : true,
        hasRow: !!k,
        month: mmap[c.name] || null
      };
      row.meta = patternOf(pattern);
      row.officeLabel = formatOffice(pattern, row.kanri_office_name, row.kanri_office_no);
      row.statusText = mergeStatus(pattern, c.name, row.month, uke);
      return row;
    }).filter(r => r.active || r.pattern === 'unknown').sort((a, b) => {
      if (a.meta.order !== b.meta.order) return a.meta.order - b.meta.order;
      if (a.sort_no !== b.sort_no) return a.sort_no - b.sort_no;
      return a.name.localeCompare(b.name, 'ja');
    });
  }

  const api = { PATTERNS, patternOf, yenCap, formatOffice, currentChildren, mergeStatus, ukeBits, buildRows, progressState, attachProgress, progressBannerHtml, deadlines, sendSlotId };
  api.bannerFor = async function (ym) {
    try {
      const [kids, infos, kanri, months, offices, ocs, subs, flags, results, amounts, links] = await Promise.all([
        sb('leo_children?select=name,jukyusha_no,cap_monthly,mushouka,kind,contract_end&order=name'),
        sb('leo_child_info?select=name,left_on,sort_order'),
        sb('leo_jg_kanri?order=sort_no,child'),
        sb('leo_jg_kanri_month?ym=eq.' + ym + '&order=child').catch(() => []),
        sb('leo_jg_office?select=id,name,office_no,office_no_alt,is_test,active&order=sort_no,id'),
        sb('leo_jg_office_child?select=id,office_id,child,active,from_ym,to_ym&order=id'),
        sb('leo_jg_sub?ym=eq.' + ym + '&select=id,office_id,version,source,submitted_at,leo_jg_sub_row(oc_id,child,total_yen,num_wrong)&order=version'),
        sb('leo_jg_numflag?ym=eq.' + ym + '&select=office_id,oc_id,child,note,resolved_at'),
        sb('leo_jg_result?ym=eq.' + ym + '&is_test=eq.false&select=child,version,result_kind,provisional,note,is_test,created_at&order=version'),
        sb('leo_jogan_amount?ym=eq.' + ym + '&select=child,total_yen').catch(() => []),
        sb('leo_jg_link?ym=eq.' + ym + '&select=office_id,revoked_at,deadline,expires_at').catch(() => [])
      ]);
      const uke = { ym, offices: offices || [], ocs: ocs || [], subs: subs || [], flags: flags || [], results: results || [] };
      const amt = {}; (amounts || []).forEach(a => { amt[a.child] = a; });
      const rows = attachProgress(buildRows(kids || [], infos || [], kanri || [], months || [], uke), uke, amt, links || [], ym);
      const banner = progressBannerHtml(ym, rows) + '<p class="note"><a href="#leo/jogan_list">一覧で詳しく見る</a></p>';
      return { ym, rows, html: css() + banner, done: rows.filter(r => r.st.done === true).length, all: rows.filter(r => r.st.done !== null).length };
    } catch (e) { return { ym, rows: [], html: '', error: e.message }; }
  };
  Object.assign(g, { LEO_JG_KANRI: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof LEO_VIEWS === 'undefined') return;

  const S = { ym: '', msg: '', edit: null, adding: false };
  const D = { kids: [], infos: [], kanri: [], months: [], uke: {} };
  const ymAdd = (ym, n) => { const [y, m] = ym.split('-').map(Number), d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  function defYm() { const t = today(); return +t.slice(8, 10) >= 25 ? t.slice(0, 7) : ymAdd(t.slice(0, 7), -1); }
  const keyOf = s => encodeURIComponent(s);

  function css() {
    return `<style>
      .jgk{font-size:16px;line-height:1.55}
      .jgk h3{margin:0 0 8px}
      .jgk .cardg{border-radius:10px;padding:12px 14px;margin:14px 0;border:1px solid var(--line,#ddd)}
      .jgk table{width:100%;border-collapse:collapse;background:#fff}
      .jgk th,.jgk td{border-bottom:1px solid #e5e7eb;padding:8px 10px;text-align:left;vertical-align:top}
      .jgk th{background:#f8f5f0;font-size:13px;white-space:nowrap}
      .jgk .tag{display:inline-block;font-size:13px;font-weight:bold;padding:2px 8px;border-radius:999px;border:1px solid currentColor}
      .jgk .ask{background:#fff4e5;font-weight:bold;color:#9a3412}
      .jgk .nav{margin:8px 0 14px}
      .jgk .nav a{margin-right:12px}
      .jgk textarea,.jgk input,.jgk select{width:100%;max-width:28em}
      .jgk .form{background:#fff;border:1px solid #cbd5e1;border-left:4px solid #2563eb;border-radius:8px;padding:12px;margin:10px 0}
      .jgb{background:#f7f4ee;border:1px solid #d4cdbe;border-radius:4px;padding:12px 14px;margin:8px 0 16px;color:#1f2a22}
      .jgb h4{margin:0 0 8px;font-size:17px;border-left:6px solid #3d6b4f;padding-left:8px}
      .jgb .sum{font-size:18px;font-weight:bold;margin:4px 0 8px}
      .jgb .bar{height:16px;background:#e6e1d6;border:1px solid #c9c2b3;border-radius:2px;overflow:hidden;margin:0 0 8px}
      .jgb .bar>i{display:block;height:100%;background:#3d6b4f}
      .jgb .dues{margin:0 0 10px;font-size:14px}
      .jgb .dues b.late{color:#b23a2a}
      .jgb .st{display:inline-block;min-width:7em;text-align:center;border-radius:3px;padding:2px 8px;font-weight:bold;font-size:13px;color:#fff}
      .jgb .st.ok,.jgk .st.ok{background:#3d6b4f}.jgb .st.got,.jgk .st.got{background:#2b7a8a}
      .jgb .st.warn,.jgk .st.warn{background:#c98416}.jgb .st.wait,.jgk .st.wait{background:#6b7280}
      .jgb .st.late,.jgk .st.late{background:#b23a2a}.jgb .st.ask,.jgk .st.ask{background:#c0561a}
      .jgb .st.none,.jgk .st.none{background:#9aa09a}
      .jg-month-actions{min-height:8px;margin:4px 0 0}
      .jg-send-slot{white-space:nowrap;min-width:4.5em}
      .jgk .st{display:inline-block;min-width:7em;text-align:center;border-radius:3px;padding:2px 8px;font-weight:bold;font-size:13px;color:#fff}
      @media(min-width:960px){.jgk{font-size:20px}.jgk th{font-size:16px}.jgk td{font-size:18px}.jgk .note{font-size:17px}}
    </style>`;
  }

  async function load() {
    const ym = S.ym;
    const [kids, infos, kanri, months, offices, ocs, subs, flags, results, amounts, links] = await Promise.all([
      sb('leo_children?select=name,jukyusha_no,cap_monthly,mushouka,kind,contract_end&order=name'),
      sb('leo_child_info?select=name,left_on,sort_order'),
      sb('leo_jg_kanri?order=sort_no,child'),
      sb('leo_jg_kanri_month?ym=eq.' + ym + '&order=child'),
      sb('leo_jg_office?select=id,name,office_no,office_no_alt,is_test,active&order=sort_no,id'),
      sb('leo_jg_office_child?select=id,office_id,child,active,from_ym,to_ym&order=id'),
      sb('leo_jg_sub?ym=eq.' + ym + '&select=id,office_id,version,source,submitted_at,leo_jg_sub_row(oc_id,child,total_yen,num_wrong)&order=version'),
      sb('leo_jg_numflag?ym=eq.' + ym + '&select=office_id,oc_id,child,note,resolved_at'),
      sb('leo_jg_result?ym=eq.' + ym + '&is_test=eq.false&select=child,version,result_kind,provisional,note,is_test,created_at&order=version'),
      sb('leo_jogan_amount?ym=eq.' + ym + '&select=child,total_yen').catch(() => []),
      sb('leo_jg_link?ym=eq.' + ym + '&select=office_id,revoked_at,deadline,expires_at').catch(() => [])
    ]);
    D.kids = kids || []; D.infos = infos || []; D.kanri = kanri || []; D.months = months || [];
    D.uke = { ym, offices: offices || [], ocs: ocs || [], subs: subs || [], flags: flags || [], results: results || [] };
    D.amounts = {}; (amounts || []).forEach(a => { D.amounts[a.child] = a; });
    D.links = links || [];
  }

  function groupHtml(rows, plain) {
    const groups = [];
    rows.forEach(r => {
      const g0 = groups[groups.length - 1];
      if (!g0 || g0.key !== r.meta.key) groups.push({ key: r.meta.key, meta: r.meta, rows: [r] });
      else g0.rows.push(r);
    });
    return groups.map(g0 => {
      const body = g0.rows.map(r => {
        const ask = r.pattern === 'unknown' ? ' class="ask"' : '';
        const cap = yenCap(r.cap_monthly, r.mushouka);
        const other = r.other_offices ? esc(r.other_offices) : '—';
        const note = r.note ? `<div class="note">${esc(r.note)}</div>` : '';
        const st = r.st || { label: r.statusText || '—', cls: 'wait' };
        return `<tr${ask}>
          <td><b>${esc(r.name)}</b></td>
          <td>${esc(r.jukyusha_no || '—')}</td>
          <td>${esc(cap)}</td>
          <td><b>${esc(r.officeLabel)}</b></td>
          <td>${other}</td>
          ${plain ? `<td>${esc(r.partner_email || '—')}${note}</td>` : `<td><span class="st ${esc(st.cls)}">${esc(st.label)}</span>${note}</td>
          <td class="jg-send-slot" id="${sendSlotId(r.name)}" data-child="${esc(r.name)}" data-pattern="${esc(r.pattern)}" data-ym="${esc(S.ym)}"></td>`}
          <td style="white-space:nowrap"><button type="button" class="back" onclick="jgkEdit('${keyOf(r.name)}')">直す</button></td>
        </tr>`;
      }).join('');
      return `<div class="cardg" style="background:${g0.meta.bg};border-color:${g0.meta.border}">
        <h4 style="margin:0 0 8px;color:${g0.meta.fg}">${esc(g0.meta.group)}（${g0.rows.length}人）</h4>
        ${plain ? '' : `<p class="note" style="margin:0 0 8px">${esc(g0.meta.action)}</p>`}
        <div class="sheet-scroll"><table>
          <tr><th>児童</th><th>受給者証番号</th><th>上限月額</th><th>管理事業所</th><th>レオ以外に使っている事業所</th>${plain ? '<th>相手メール</th>' : '<th>状態</th><th>送信</th>'}<th></th></tr>
          ${body}
        </table></div>
      </div>`;
    }).join('');
  }

  function formHtml(row, isNew) {
    const p = row && row.pattern ? row.pattern : 'unknown';
    const opts = ['unknown', 'A', 'B', 'none'].map(k => {
      const m = PATTERNS[k];
      return `<option value="${k}"${p === k ? ' selected' : ''}>${esc(m.group)}</option>`;
    }).join('');
    const month = (row && row.month) || {};
    const kidsLeft = currentChildren(D.kids, D.infos).filter(c => isNew ? !D.kanri.some(k => k.child === c.name) : true);
    const childField = isNew
      ? `<label>児童<br><select id="jgk_child">${kidsLeft.map(c => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('') || '<option value="">（追加できる児童がありません）</option>'}</select></label>`
      : `<p><b>${esc(row.name)}</b></p><input type="hidden" id="jgk_child" value="${esc(row.name)}">`;
    return `<div class="form" id="jgk_form">
      <h4 style="margin:0 0 8px">${isNew ? '行を追加' : '「' + esc(row.name) + '」を直す'}</h4>
      ${childField}
      <label>管理<br><select id="jgk_pattern">${opts}</select></label>
      <label>管理事業所名（レオ管理なら「レオ」）<br><input id="jgk_oname" maxlength="200" value="${esc((row && row.kanri_office_name) || '')}"></label>
      <label>管理事業所番号（10桁。分からなければ空）<br><input id="jgk_ono" inputmode="numeric" maxlength="10" value="${esc((row && row.kanri_office_no) || '')}" placeholder="例 2450201047"></label>
      <label>レオ以外に使っている事業所<br><textarea id="jgk_other" rows="2" maxlength="500">${esc((row && row.other_offices) || '')}</textarea></label>
      <label>相手メール（任意）<br><input id="jgk_email" maxlength="300" value="${esc((row && row.partner_email) || '')}"></label>
      <label>メモ<br><textarea id="jgk_note" rows="2" maxlength="1000">${esc((row && row.note) || '')}</textarea></label>
      <label>並び順<br><input id="jgk_sort" type="number" value="${row && row.sort_no != null ? row.sort_no : 99}" style="width:6em"></label>
      <h4 style="margin:12px 0 6px">${S.ym.replace('-', '年')}月の状況</h4>
      <label>管理結果（空＝まだ）<br><select id="jgk_rk">
        <option value="">（まだ）</option>
        ${[1, 2, 3].map(n => `<option value="${n}"${Number(month.result_kind) === n ? ' selected' : ''}>【${n}】</option>`).join('')}
      </select></label>
      <label>当月の状況<br><input id="jgk_st" maxlength="300" value="${esc(month.status || '')}" placeholder="例 結果票受領、他社未着"></label>
      <label>当月のメモ<br><textarea id="jgk_mnote" rows="2" maxlength="1000">${esc(month.note || '')}</textarea></label>
      <p style="margin:10px 0">
        <button type="button" onclick="jgkSave()">保存する</button>
        <button type="button" class="back" onclick="jgkCancel()">やめる</button>
        ${isNew ? '' : '<button type="button" class="back" onclick="jgkDelete()">この行を消す</button>'}
        <span id="jgk_fmsg" class="note"></span>
      </p>
    </div>`;
  }

  function readForm() {
    const child = (($('jgk_child') || {}).value || '').trim();
    const pattern = (($('jgk_pattern') || {}).value || '').trim();
    const no = (($('jgk_ono') || {}).value || '').trim();
    const rk = (($('jgk_rk') || {}).value || '').trim();
    return {
      child,
      pattern,
      kanri_office_name: (($('jgk_oname') || {}).value || '').trim() || null,
      kanri_office_no: no || null,
      other_offices: (($('jgk_other') || {}).value || '').trim() || null,
      partner_email: (($('jgk_email') || {}).value || '').trim() || null,
      note: (($('jgk_note') || {}).value || '').trim() || null,
      sort_no: Number(($('jgk_sort') || {}).value || 0) || 0,
      active: true,
      result_kind: rk ? Number(rk) : null,
      status: (($('jgk_st') || {}).value || '').trim() || null,
      mnote: (($('jgk_mnote') || {}).value || '').trim() || null
    };
  }

  window.jgkEdit = function (enc) {
    const name = decodeURIComponent(enc || '');
    S.edit = name; S.adding = false;
    renderLeoView('jogan_list');
  };
  window.jgkAdd = function () { S.edit = null; S.adding = true; renderLeoView('jogan_list'); };
  window.jgkCancel = function () { S.edit = null; S.adding = false; renderLeoView('jogan_list'); };
  window.jgkShift = function (d) { S.ym = ymAdd(S.ym, d); S.msg = ''; renderLeoView('jogan_list'); };
  window.jgkMonth = function (v) { if (/^\d{4}-\d{2}$/.test(v || '')) { S.ym = v; S.msg = ''; renderLeoView('jogan_list'); } };

  window.jgkSave = async function () {
    const msg = $('jgk_fmsg');
    const v = readForm();
    if (!v.child) { if (msg) msg.textContent = '児童を選んでください。'; return; }
    if (!PATTERNS[v.pattern]) { if (msg) msg.textContent = '管理を選んでください。'; return; }
    if (v.kanri_office_no && !/^\d{10}$/.test(v.kanri_office_no)) { if (msg) msg.textContent = '事業所番号は10桁の数字、または空です。'; return; }
    if (typeof DEMO !== 'undefined' && DEMO) { if (msg) msg.textContent = '見本モードでは保存しません。'; return; }
    try {
      await sb('leo_jg_kanri?on_conflict=child', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify([{
          child: v.child, pattern: v.pattern,
          kanri_office_name: v.kanri_office_name, kanri_office_no: v.kanri_office_no,
          other_offices: v.other_offices, partner_email: v.partner_email,
          note: v.note, sort_no: v.sort_no, active: true
        }])
      });
      const hasMonth = v.result_kind != null || v.status || v.mnote;
      const existing = (D.months || []).find(m => m.child === v.child);
      if (hasMonth) {
        await sb('leo_jg_kanri_month?on_conflict=ym,child', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify([{ ym: S.ym, child: v.child, result_kind: v.result_kind, status: v.status, note: v.mnote }])
        });
      } else if (existing) {
        await sb('leo_jg_kanri_month?ym=eq.' + S.ym + '&child=eq.' + encodeURIComponent(v.child), { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      }
      S.msg = v.child + 'を保存しました。';
      S.edit = null; S.adding = false;
      renderLeoView('jogan_list');
    } catch (e) { if (msg) msg.textContent = e.message; }
  };

  window.jgkDelete = async function () {
    const v = readForm();
    if (!v.child) return;
    if (!confirm(v.child + 'の管理先の行を消します。当月の状況も消えます。よいですか？')) return;
    if (typeof DEMO !== 'undefined' && DEMO) return alert('見本モードでは消しません。');
    try {
      await sb('leo_jg_kanri?child=eq.' + encodeURIComponent(v.child), { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      S.msg = v.child + 'の行を消しました。';
      S.edit = null; S.adding = false;
      renderLeoView('jogan_list');
    } catch (e) { alert(e.message); }
  };

  // 上限管理（タイルは1つ）。タブ：今月＝工程（leo_jogan_steps.js）／担当一覧＝誰がどこの管理か／他事業所＝#leo/jogan_uke
  function tabOf() { const q = new URLSearchParams((location.hash.split('?')[1]) || ''); return q.get('tab') === 'tanto' ? 'tanto' : 'now'; }
  LEO_VIEWS.jogan_list = async function () {
    if (typeof document !== 'undefined' && document.body) document.body.classList.add('wide-sheet');
    const allow = typeof canSeikyu === 'function' ? canSeikyu() : (typeof canManage === 'function' && canManage());
    if (!allow) return '<p>この画面は児発管・管理者・事務・請求担当の方だけが使えます。</p>';
    { const q = new URLSearchParams((location.hash.split('?')[1]) || ''); const y = q.get('ym'); if (/^\d{4}-\d{2}$/.test(y || '')) { S.ym = y; try { history.replaceState(null, '', location.pathname + location.search + '#leo/jogan_list' + (q.get('tab') === 'tanto' ? '?tab=tanto' : '')); } catch (e) {} } }
    if (!S.ym) S.ym = defYm();
    const ST = g.LEO_JG_STEPS;
    if (typeof DEMO !== 'undefined' && DEMO) {
      if (tabOf() === 'now' && ST && ST.view) return '<p class="note">見本データです（架空）。保存・送信はしません。</p>' + await ST.view(S.ym, 'jgkShift');
      return '<p>見本モードでは使えません。ログインして開いてください。</p>';
    }
    if (tabOf() === 'now' && ST && ST.view) return ST.view(S.ym, 'jgkShift');
    try { await load(); } catch (e) { return `<p>この画面は児発管・管理者・事務・請求担当の方だけが使えます。（${esc(e.message)}）</p>`; }
    const rows = attachProgress(buildRows(D.kids, D.infos, D.kanri, D.months, D.uke), D.uke, D.amounts || {}, D.links || [], S.ym);
    const ask = rows.filter(r => r.pattern === 'unknown');
    const editing = S.adding ? formHtml(null, true)
      : (S.edit ? formHtml(rows.find(r => r.name === S.edit) || { name: S.edit, pattern: 'unknown' }, false) : '');
    return `<div class="jst">${ST ? ST.css() + ST.headHtml(S.ym, 'tanto', 'jgkShift') : '<h3>上限管理</h3>'}</div><div class="jgk sheet-scroll">${css()}
      ${S.msg ? `<div class="card" style="background:#dcefe4">${esc(S.msg)}</div>` : ''}
      ${ask.length ? `<div class="card" style="background:#fff4e5"><b>要確認 ${ask.length}人</b> ${ask.map(r => esc(r.name)).join('、')}</div>` : ''}
      <p><button type="button" onclick="jgkAdd()">＋ 行を追加</button></p>
      <div id="jgk_edit">${editing}</div>
      ${rows.length ? groupHtml(rows, true) : '<p>在籍の児童がいません。</p>'}
    </div>`;
  };
})(typeof window !== 'undefined' ? window : globalThis);
