// レオ 上限管理の工程（#leo/jogan_list の「今月」タブ）。齊藤さん確定の見本 steps_v2（2026-12-04）どおり。
// 児童ごとに工程を横並びで出す。済み＝緑の塗り、今＝オレンジ（要確認は赤）、先＝白。ボタンは今の工程の横に1つだけ。
// レオが管理：他事業所の金額 → 結果票を作る → 送る → 済み
// 他社が管理：レオの金額 → レオの金額を送る → 結果票を受け取る → 実費請求
// レオの金額は当月の日誌・実績から自動（leoJoganSend.leoCostsForMonth）。欠けた日は金額に入れず要確認（埋めない）。
// 送信は既存の送信画面（leoJoganSend.open → leo_jgs_send → 送信係ルーチン）を開くだけ。ここからは送らない。
(function (g) {
  const STEPS = {
    A: ['他事業所の金額', '結果票を作る', '送る', '済み'],
    B: ['レオの金額', 'レオの金額を送る', '結果票を受け取る', '実費請求']
  };
  const SUM_LABEL = { A: ['他事業所の金額', '結果票', '送る', '済み'], B: ['レオの金額', 'レオの金額を送る', '結果票', '実費請求'] };
  const yen = n => (n == null || n === '' || Number.isNaN(Number(n))) ? '—' : Math.round(Number(n)).toLocaleString('ja-JP') + '円';
  const nm = s => String(s || '').replace(/[\s　]/g, '');

  function latestSub(subs, officeId) {
    const xs = (subs || []).filter(s => s.office_id === officeId).sort((a, b) => (a.version || 0) - (b.version || 0));
    return xs[xs.length - 1] || null;
  }
  function latestResult(results, child) {
    const xs = (results || []).filter(r => r.child === child && !r.is_test).sort((a, b) => (a.version || 0) - (b.version || 0));
    return xs[xs.length - 1] || null;
  }
  // 他事業所ごとの到着（丸：ok＝届いた／ng＝未着／flag＝先方が「利用者ではない」）
  const ocActiveIn = (c, ym) => !!c && c.active !== false && (!ym || ((!c.from_ym || c.from_ym <= ym) && (!c.to_ym || c.to_ym >= ym)));
  function officeDots(D, child, ym) {
    const byId = {}; (D.offices || []).forEach(o => { byId[o.id] = o; });
    const m = ym || D.ym;
    return (D.ocs || []).filter(c => ocActiveIn(c, m) && c.child === child).map(oc => {
      const o = byId[oc.office_id];
      if (!o || o.is_test || o.active === false) return null;
      const sub = latestSub(D.subs, o.id), row = sub ? (sub.leo_jg_sub_row || []).find(r => r.oc_id === oc.id) : null;
      const flag = (D.flags || []).find(f => f.oc_id === oc.id && !f.resolved_at);
      const total = row && row.total_yen != null ? row.total_yen : null;
      return { id: o.id, name: o.name, total, st: flag ? 'flag' : (total != null ? 'ok' : 'ng') };
    }).filter(Boolean);
  }
  const mk = (labels, states) => labels.map((label, i) => ({ label, state: states[i] }));

  // 1人分の工程。D={kanri, months, results, sends, offices, ocs, subs, flags, jippi, costs}、row={name, pattern}
  function childSteps(D, row) {
    const child = row.name, pat = row.pattern;
    const cost = (D.costs || {})[child] || null;
    const cs = (g.leoJoganSend && g.leoJoganSend.childStatus) ? g.leoJoganSend.childStatus : null;
    const st = cs && (pat === 'A' || pat === 'B') ? cs(D, child) : { state: 'none', docs: [] };
    const month = (D.months || []).find(m => m.child === child) || {};
    const base = { child, pattern: pat, cost, month };
    if (pat === 'none') return Object.assign(base, { group: 'none', skip: '不要', done: null });
    if (pat !== 'A' && pat !== 'B') return Object.assign(base, { group: 'none', skip: '担当が未登録', ask: true, done: false, btn: { label: '担当一覧', kind: 'ask', act: { t: 'tanto' } } });
    const askOf = () => !cost ? ['記録なし'] : (cost.cost == null ? (cost.ask && cost.ask.length ? cost.ask : ['金額を出せません']) : (cost.ask || []));
    if (pat === 'A') {
      const dots = officeDots(D, child);
      const res = latestResult(D.results, child), final = res && !res.provisional ? res : null;
      const s1 = dots.some(d => d.st === 'flag') ? 'ask' : (dots.every(d => d.st === 'ok') ? 'done' : 'now');
      const leoAsk = askOf();
      const stale = final && (dots.some(d => { const l = (final.lines || []).find(x => String(x.office_id) === String(d.id)); return d.total != null && l && Number(l.total) !== Number(d.total); })
        || (cost && cost.cost != null && !leoAsk.length && Number(final.leo_total) !== Number(cost.cost)));
      let s2 = 'fut', s3 = 'fut', btn = null;
      if (s1 === 'done') {
        if (leoAsk.length && st.state !== 'sent') { s2 = 'ask'; btn = { label: '欠けを見る', kind: 'ask', act: { t: 'ask' } }; }   // 要確認のあいだは送らせない
        else if (final && !stale) s2 = 'done';
        else if (leoAsk.length) { s2 = 'ask'; btn = { label: '欠けを見る', kind: 'ask', act: { t: 'ask' } }; }
        else { s2 = 'now'; btn = { label: stale ? '作り直す' : '作る', kind: 'go', act: { t: 'uke', child } }; }
      } else if (s1 === 'ask') btn = { label: '確かめる', kind: 'ask', act: { t: 'uke', child } };
      else { const miss = dots.find(d => d.st === 'ng'); btn = { label: '取り込む', kind: 'wait', act: { t: 'proxy', office: miss ? miss.id : null } }; }
      if (s2 === 'done') {
        if (st.state === 'sent' || (st.state === 'none' && final)) s3 = 'done';
        else if (st.state === 'queued') { s3 = 'now'; btn = { label: '送信中', kind: 'busy', act: { t: 'send', child } }; }
        else if (st.state === 'no_email') { s3 = 'ask'; btn = { label: '宛先', kind: 'ask', act: { t: 'send', child } }; }
        else if (st.state === 'failed') { s3 = 'ask'; btn = { label: '送る', kind: 'ask', act: { t: 'send', child } }; }
        else { s3 = 'now'; btn = { label: '送る', kind: 'ok', act: { t: 'send', child } }; }
      }
      const s4 = s3 === 'done' ? 'done' : 'fut';
      const steps = mk(STEPS.A, [s1, s2, s3, s4]);
      steps[0].dots = dots;
      const done = s4 === 'done';
      return Object.assign(base, { group: 'A', steps, cur: done ? 3 : steps.findIndex(s => s.state === 'now' || s.state === 'ask'), done, btn: done ? null : btn,
        askList: s2 === 'ask' ? leoAsk : [], result: final });
    }
    // 他社が管理
    if (/利用なし|手続き不要/.test(month.status || '')) return Object.assign(base, { group: 'B', skip: '不要', done: null });
    const review = D.reviews ? D.reviews.child(child) : null;
    base.review = review;
    base.kanri = (D.kanri || []).find(k => k.child === child) || null;
    const issueText = i => (i.day ? i.day + ' ' : '') + i.reason;
    const leoAsk = review ? review.issues.map(issueText) : askOf();
    const sentish = st.state === 'sent' || st.state === 'received' || (st.docs || []).some(d => d.state === 'sent');
    let s1 = leoAsk.length ? 'ask' : 'done', s2 = 'fut', s3 = 'fut', s4 = 'fut', btn = null;
    if (sentish) { s2 = 'done'; if (s1 === 'ask') s1 = 'done'; }
    else if (review && !review.confirmed) { s1 = leoAsk.length ? 'ask' : 'now'; btn = { label: '確認する', kind: 'wait', act: { t: 'send', child } }; }
    else if (s1 === 'ask') btn = { label: review ? '確かめる' : '欠けを見る', kind: 'ask', act: review ? { t: 'send', child } : { t: 'ask' } };
    else if (st.state === 'queued') { s2 = 'now'; btn = { label: '送信中', kind: 'busy', act: { t: 'send', child } }; }
    else if (st.state === 'no_email') { s2 = 'ask'; btn = { label: '宛先', kind: 'ask', act: { t: 'send', child } }; }
    else if (st.state === 'failed') { s2 = 'ask'; btn = { label: '送る', kind: 'ask', act: { t: 'send', child } }; }
    else { s2 = 'now'; btn = { label: '送る', kind: 'ok', act: { t: 'send', child } }; }
    const got = month.result_kind != null && month.leo_burden != null;
    if (s2 === 'done') {
      if (got) s3 = 'done';
      else { s3 = 'now'; btn = { label: '取り込む', kind: 'wait', act: { t: 'send', child } }; }
    }
    if (s3 === 'done') {
      const j = (D.jippi || []).find(x => x.child === child);
      if (j && j.burden != null && Number(j.burden) === Number(month.leo_burden)) s4 = 'done';
      else { s4 = 'now'; btn = { label: '実費へ', kind: 'go', act: { t: 'jippi' } }; }
    }
    const steps = mk(STEPS.B, [s1, s2, s3, s4]);
    const done = s4 === 'done';
    return Object.assign(base, { group: 'B', steps, cur: done ? 3 : steps.findIndex(s => s.state === 'now' || s.state === 'ask'), done, btn: done ? null : btn,
      askList: s1 === 'ask' ? leoAsk : [] });
  }
  // 月全体：工程ごとに今いる人数（済みは別に数える）
  function summary(items) {
    const out = {};
    ['A', 'B'].forEach(k => {
      const xs = items.filter(x => x.group === k && x.steps), cnt = [0, 0, 0, 0], ask = [false, false, false, false];
      xs.forEach(x => { if (x.done) return; const i = x.cur < 0 ? 0 : x.cur; cnt[i]++; if (x.steps[i] && x.steps[i].state === 'ask') ask[i] = true; });
      out[k] = { all: xs.length, done: xs.filter(x => x.done).length, cnt, ask };
    });
    return out;
  }

  const api = { STEPS, SUM_LABEL, childSteps, summary, officeDots };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  g.LEO_JG_STEPS = Object.assign(g.LEO_JG_STEPS || {}, api);
  if (typeof document === 'undefined') return;

  // ===== 画面 =====
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let LAST = { ym: '', items: [] };
  async function load(ym) {
    const sb0 = (p) => (typeof DEMO !== 'undefined' && DEMO) ? g.leoJoganSend.demoDb(p) : sb(p);
    const [kids, infos, kanri, months, results, sends, offices, ocs, subs, flags, jippi, costs] = await Promise.all([
      sb0('leo_children?select=name,jukyusha_no,city_no,cap_monthly,mushouka,kind,contract_end&order=name'),
      sb0('leo_child_info?select=name,left_on,sort_order,guardian_name'),
      sb0('leo_jg_kanri?order=sort_no,child'),
      sb0(`leo_jg_kanri_month?ym=eq.${ym}`),
      sb0(`leo_jg_result?ym=eq.${ym}&is_test=eq.false&order=version`),
      sb0(`leo_jg_send?ym=eq.${ym}&order=id&select=id,ym,child,doc_kind,doc_version,office_id,office_name,office_no,to_email,is_test,status,source,sent_at`),
      sb0('leo_jg_office?order=sort_no,id'),
      sb0('leo_jg_office_child?order=id'),
      sb0(`leo_jg_sub?ym=eq.${ym}&select=id,office_id,version,submitted_at,leo_jg_sub_row(oc_id,child,total_yen,num_wrong)&order=version`),
      sb0(`leo_jg_numflag?ym=eq.${ym}&select=office_id,oc_id,child,resolved_at`),
      sb0(`leo_jippi?ym=eq.${ym}&select=child,burden`).catch(() => []),
      g.leoJoganSend.reviewMonth ? Promise.resolve({}) : g.leoJoganSend.leoCostsForMonth(ym, true)]);
    const reviews = g.leoJoganSend.reviewMonth ? await g.leoJoganSend.reviewMonth(ym, true) : null;
    return { ym, kids, infos, kanri, months, results, sends, offices, ocs, subs, flags, jippi, costs: reviews ? reviews.costs : costs, reviews };
  }
  function css() {
    return `<style>
      .jst{--done:#2f7a4a;--now:#e8833a;--ask:#c0452a;--line:#e6e1d6;--sub:#6b7268;color:#1c241e;font-size:15px}
      .jst .head{display:flex;align-items:center;gap:12px;margin:0 0 10px;flex-wrap:wrap}
      .jst .head h3{margin:0;font-size:22px}
      .jst .ym{display:flex;align-items:center;gap:6px;margin-left:auto}.jst .ym b{font-size:18px}
      .jst .ym button{width:34px;height:34px;min-height:0;padding:0;border:1px solid #c9c3b8;background:#fff;color:#1c241e;border-radius:8px;font-size:16px;cursor:pointer}
      .jst .tabs{display:flex;gap:6px;margin:0 0 14px;flex-wrap:wrap}
      .jst .tabs a{padding:7px 16px;border-radius:999px;background:#fff;border:1px solid #d4cdbe;font-size:15px;font-weight:700;color:#1c241e;text-decoration:none}
      .jst .tabs a.on{background:#1c241e;color:#fff;border-color:#1c241e}
      .jst .sum{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0 0 16px}@media(max-width:760px){.jst .sum{grid-template-columns:1fr}}
      .jst .sg{background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px 10px}
      .jst .sg .k{font-size:14px;font-weight:800;margin:0 0 8px;display:flex;justify-content:space-between}.jst .sg .k em{font-style:normal;color:var(--sub)}
      .jst .pipe{display:grid;grid-template-columns:repeat(4,1fr)}
      .jst .pc{text-align:center}.jst .pc .n{font-size:24px;font-weight:800;line-height:1.1;color:#9a958c}.jst .pc .l{font-size:12px;color:var(--sub);font-weight:700;line-height:1.25;min-height:2.4em}
      .jst .pc .bar{height:8px;background:#eee9df;margin-top:6px}.jst .pc .bar i{display:block;height:100%;background:var(--now)}
      .jst .pc.has .n{color:var(--now)}.jst .pc.ask .n{color:var(--ask)}.jst .pc.ask .bar i{background:var(--ask)}
      .jst .pc.fin .n{color:var(--done)}.jst .pc.fin .bar i{background:var(--done)}
      .jst .sec{font-size:13px;font-weight:800;color:var(--sub);margin:16px 0 8px;letter-spacing:.06em}
      .jst .row{background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px 14px 10px;margin:0 0 8px;display:grid;grid-template-columns:150px 1fr 120px;gap:10px;align-items:center}
      @media(max-width:760px){.jst .row{grid-template-columns:1fr;}.jst .act{text-align:left!important}}
      .jst .row.fin{opacity:.7}.jst .row.skip{grid-template-columns:150px 1fr;opacity:.62}
      .jst .who b{display:block;font-size:17px;font-weight:800;margin:0 0 3px}
      .jst .tag{display:inline-block;font-size:11px;font-weight:800;padding:1px 7px;border-radius:999px;background:#eef6f0;color:var(--done)}
      .jst .tag.b{background:#eef1f8;color:#2a4a8a}.jst .tag.g{background:#eee;color:#555}
      .jst .yen{display:block;font-size:12px;color:var(--sub);margin-top:4px;font-variant-numeric:tabular-nums}
      .jst .yen a{color:var(--sub)}
      .jst .st{display:flex;align-items:flex-start;width:100%}
      .jst .step{flex:1;min-width:0;text-align:center;position:relative}
      .jst .step:not(:last-child)::after{content:"";position:absolute;top:15px;left:calc(50% + 16px);right:calc(-50% + 16px);height:4px;background:#e4dfd4;border-radius:2px}
      .jst .step.done:not(:last-child)::after{background:var(--done)}
      .jst .dot{width:30px;height:30px;border-radius:50%;margin:0 auto;position:relative;z-index:1;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:800;color:#fff;background:#fff;border:3px solid #d8d3c8;box-sizing:border-box}
      .jst .step.done .dot{background:var(--done);border-color:var(--done)}
      .jst .step.now .dot{background:var(--now);border-color:var(--now);width:36px;height:36px;margin-top:-3px;box-shadow:0 0 0 4px #f3d2b3}
      .jst .step.ask .dot{background:var(--ask);border-color:var(--ask);width:36px;height:36px;margin-top:-3px;box-shadow:0 0 0 4px #f3c4b8}
      .jst .step.fut .dot{color:transparent}
      .jst .lab{margin-top:6px;font-size:12px;font-weight:700;color:#8a857c;line-height:1.25}
      .jst .step.done .lab{color:var(--done)}.jst .step.now .lab{color:#b35a12;font-weight:800}.jst .step.ask .lab{color:var(--ask);font-weight:800}
      .jst .off{display:flex;justify-content:center;gap:6px;margin-top:3px;flex-wrap:wrap}
      .jst .off i{display:inline-flex;align-items:center;gap:3px;font-style:normal;font-size:11px;font-weight:700;color:#7a756c}
      .jst .off i::before{content:"";width:9px;height:9px;border-radius:50%;background:#fff;border:2px solid var(--ask);box-sizing:border-box}
      .jst .off i.ok{color:var(--done)}.jst .off i.ok::before{background:var(--done);border-color:var(--done)}
      .jst .off i.flag{color:var(--ask)}.jst .off i.flag::before{background:var(--ask)}
      .jst .act{text-align:right}
      .jst .btn{display:inline-block;border:0;border-radius:10px;padding:10px 14px;font-size:15px;font-weight:800;min-width:100px;min-height:0;cursor:pointer;width:auto}
      .jst .btn.go{background:var(--now);color:#fff}.jst .btn.ok{background:var(--done);color:#fff}.jst .btn.ask{background:var(--ask);color:#fff}
      .jst .btn.wait{background:#fff;color:#444;border:1px solid #c9c3b8}.jst .btn.busy{background:#eee;color:#777;cursor:default}
      .jst .chk{color:var(--done);font-size:24px;font-weight:800;text-align:center}
      .jst .more{grid-column:1/-1;background:#fbf8f2;border-radius:8px;padding:8px 10px;font-size:13px;margin-top:2px}
      .jst .more.red{background:#fde8e3;color:#8a2a17}.jst .more a{color:inherit}
@media(min-width:961px){
.jst .row.brow{grid-template-columns:minmax(0,1fr) auto}
.jst .row.brow>.who{display:flex;align-items:center;flex-wrap:wrap;gap:8px 16px}
.jst .row.brow>.who>b{margin:0;overflow-wrap:anywhere}
.jst .row.brow>.who .yen{display:inline}
.jst .row.brow>.st{grid-column:1/-1;grid-row:2;padding-top:8px}
.jst .row.brow>.act{grid-column:2;grid-row:1}
.jst .row.brow .lab{line-height:1.4}
}
.jst .ym button{width:auto;min-width:36px;padding:2px 8px}
.jst .pending{color:#9a4b00}.jst .bpending{background:#fff4df;color:#7c3d00;border-radius:10px;padding:10px 14px;font-size:14px;font-weight:700}.jst .bdetail{grid-column:1/-1;font-size:13px;line-height:1.6;overflow-wrap:anywhere;border-top:1px solid var(--line);padding-top:7px}.jst .bdetail .dest{color:var(--sub)}.jst .bdetail ul{list-style:none;margin:6px 0 0;padding:8px 10px;background:#fff4e5;border-radius:8px;color:#7c3514}.jst .bdetail li+li{margin-top:4px}.jst .bdetail a{color:inherit}
      .jst .plain{font-size:14px;font-weight:700;color:var(--sub)}
      @media(min-width:960px){.jst{font-size:17px}.jst .lab{font-size:14px}.jst .who b{font-size:19px}.jst .yen{font-size:14px}.jst .off i{font-size:13px}.jst .btn{font-size:17px}}
    </style>`;
  }
  function tabsHtml(active, ym) {
    const t = (k, href, label) => `<a href="${href}"${active === k ? ' class="on"' : ''}>${label}</a>`;
    return `<div class="tabs">${t('now', '#leo/jogan_list', '今月')}${t('tanto', '#leo/jogan_list?tab=tanto', '担当一覧')}${t('uke', '#leo/jogan_uke' + (ym ? '?ym=' + ym : ''), '他事業所')}</div>`;
  }
  function headHtml(ym, active, shiftFn) {
    const [y, m] = ym.split('-').map(Number);
    return `<div class="head"><h3>上限管理</h3><div class="ym"><button type="button" onclick="${shiftFn}(-1)" aria-label="前の月">←</button><b>${y}年${m}月</b><button type="button" onclick="${shiftFn}(1)" aria-label="次の月">→</button></div></div>${tabsHtml(active, ym)}`;
  }
  function sumHtml(items) {
    const S = summary(items);
    const box = k => {
      const s = S[k]; if (!s.all) return '';
      const max = Math.max(1, ...s.cnt);
      const cells = SUM_LABEL[k].map((l, i) => {
        const isLast = i === 3 && k === 'A', n = isLast ? s.done : s.cnt[i];
        const cls = isLast ? 'fin' : (s.ask[i] ? 'ask' : (n ? 'has' : ''));
        return `<div class="pc ${cls}"><div class="n">${n}</div><div class="l">${l}</div><div class="bar"><i style="width:${Math.round(n * 100 / (isLast ? Math.max(1, s.all) : max))}%"></i></div></div>`;
      }).join('');
      return `<div class="sg"><div class="k">${k === 'A' ? 'レオが管理' : '他社が管理'} <em>${k === 'B' ? '済み ' + s.done + '／' : ''}${s.all}人</em></div><div class="pipe">${cells}</div></div>`;
    };
    return `<div class="sum">${box('A')}${box('B')}</div>`;
  }
  function costLine(x) {
    const v = x.review;
    const c = v ? v.base : x.cost, parts = [];
    if (v) {
      const unsent = !(x.steps && x.steps[1] && x.steps[1].state === 'done');
      if (!v.confirmed && (unsent || c.cost == null)) parts.push('<b class="pending">実績未確定</b>');
      else if (v.issues.some(i => i.level === 'block') || c.cost == null) parts.push('<b>総費用額は未確定</b>');
      else parts.push('レオ総費用額 ' + (v.issues.length && unsent ? '（暫定）' : '') + yen(c.cost) + (c.c ? ' <a href="javascript:void 0" onclick="jstMore(\'' + esc(x.key) + '\',\'cost\')">内訳</a>' : ''));
    } else if (c && c.cost != null && !(c.ask || []).length) parts.push(`レオ ${yen(c.cost)}${c.c ? ` <a href="javascript:void 0" onclick="jstMore('${esc(x.key)}','cost')">内訳</a>` : ''}`);
    if (x.group === 'A' && x.result) parts.push(`結果【${x.result.result_kind}】`);
    if (x.group === 'B' && x.month && x.month.leo_burden != null) parts.push(`負担 ${yen(x.month.leo_burden)}`);
    return parts.length ? `<span class="yen">${parts.join('　')}</span>` : '';
  }
  function moreCost(c) {
    const k = c.c; if (!k) return '';
    return `利用 ${k.use}日${k.hol ? `（休業日 ${k.hol}）` : ''}・欠席時対応 ${k.absn}回・送迎 ${k.trips}回 ＝ 所定 ${k.sub.toLocaleString()}＋処遇改善Ⅲ ${k.shogu.toLocaleString()}＝${k.units.toLocaleString()}単位 × 10.36円${(c.warn || []).length ? '<br>' + c.warn.map(esc).join('<br>') : ''}`;
  }
  function moreAsk(list) {
    return list.map(w => { const m = /^(\d{4}-\d{2}-\d{2})\s/.exec(w); return m ? `<a href="#leo/nikki?day=${m[1]}">${esc(w)}</a>` : esc(w); }).join('<br>');
  }
  function rowHtml(x) {
    const tag = x.pattern === 'A' ? '<span class="tag">レオが管理</span>' : x.pattern === 'B' ? '<span class="tag b">他社が管理</span>' : '<span class="tag g">管理なし</span>';
    const who = `<div class="who"><b>${esc(x.child)}</b>${tag}${costLine(x)}</div>`;
    if (!x.steps) {
      const b = x.btn ? `<button type="button" class="btn ${x.btn.kind}" onclick="jstAct('${esc(x.key)}')">${esc(x.btn.label)}</button>` : '';
      return `<div class="row skip">${who}<div class="plain">${esc(x.skip)} ${b}</div></div>`;
    }
    const steps = x.steps.map((s, i) => `<div class="step ${s.state}"><div class="dot">${s.state === 'done' ? '✓' : s.state === 'ask' ? '!' : i + 1}</div><div class="lab">${esc(s.label)}${s.state === 'ask' ? '<br>要確認' : ''}</div>${s.dots && s.dots.length ? `<div class="off">${s.dots.map(d => `<i class="${d.st}">${esc(d.name)}</i>`).join('')}</div>` : ''}</div>`).join('');
    const act = x.done ? '<span class="chk">✓</span>' : (x.btn ? `<button type="button" class="btn ${x.btn.kind}" ${x.btn.kind === 'busy' ? 'disabled' : ''} onclick="jstAct('${esc(x.key)}')">${esc(x.btn.label)}</button>` : '');
    const html = `<div class="row${x.done ? ' fin' : ''}" id="jst_${esc(x.key)}">${who}<div class="st">${steps}</div><div class="act">${act}</div><div class="more red" id="jst_m_${esc(x.key)}" ${x.askList && x.askList.length && !x.review ? '' : 'hidden'}>${x.askList && x.askList.length ? moreAsk(x.askList) : ''}</div></div>`;
    if (!x.review) return html;
    const v = x.review, k = x.kanri || {};
    const unsent = !(x.steps[1] && x.steps[1].state === 'done');
    let detail = '<div class="bdetail"><div class="dest">送り先：' + esc(k.kanri_office_name || '未登録') + '　' + esc(k.partner_email || '宛先未登録') + '　／　利用者負担額：空欄</div>';
    if (unsent && v.issues.length) {
      detail += '<ul>' + v.issues.map(i => {
        const href = i.type === 'parent' ? '#leo/kakunin' : (i.type === 'holiday' || i.type === 'addon') ?
          '#leo/shirushi?month=' + encodeURIComponent(v.ym) + '&day=' + encodeURIComponent(i.day) + '&child=' + encodeURIComponent(x.child) :
          i.day ? '#leo/nikki?day=' + encodeURIComponent(i.day) : '#leo/check';
        return '<li><a href="' + esc(href) + '"><b>' + (i.day ? (+i.day.slice(5, 7)) + '/' + (+i.day.slice(8, 10)) : '月全体') + '</b></a>　' +
          (i.level === 'block' ? '記録の修正が必要：' : '要確認：') + esc(i.reason) + '</li>';
      }).join('') + '</ul>';
    }
    (v.notices || []).forEach(n => { detail += '<div class="dest">' + esc(n) + '</div>'; });
    detail += '</div>';
    return (html.slice(0, -6) + detail + '</div>').replace('<div class="row', '<div class="row brow');
  }
  // その月の全員分の工程（画面と「私への依頼」の自動済で同じ判定を使う）
  async function monthItems(ym) {
    const D = await load(ym), K = g.LEO_JG_KANRI;
    const rows = K.buildRows(D.kids, D.infos, D.kanri, D.months, { offices: D.offices, ocs: D.ocs, subs: D.subs, flags: D.flags, results: D.results });
    return rows.map((r, i) => Object.assign(childSteps(D, r), { key: 'k' + i }));
  }
  async function view(ym, shiftFn) {
    let D;
    try { D = await load(ym); } catch (e) { return `<div class="jst">${css()}${headHtml(ym, 'now', shiftFn)}<p>読み込めませんでした（${esc(e.message)}）</p></div>`; }
    const K = g.LEO_JG_KANRI;
    const rows = K.buildRows(D.kids, D.infos, D.kanri, D.months, { offices: D.offices, ocs: D.ocs, subs: D.subs, flags: D.flags, results: D.results });
    const items = rows.map((r, i) => Object.assign(childSteps(D, r), { key: 'k' + i }));
    LAST = { ym, items };
    const order = x => (x.done ? 1 : 0);
    const sec = (k, title) => { const xs = items.filter(x => x.group === k).sort((a, b) => order(a) - order(b) || (a.steps ? 0 : 1) - (b.steps ? 0 : 1)); return xs.length ? `<div class="sec">${title}</div>${xs.map(rowHtml).join('')}` : ''; };
    return `<div class="jst">${css()}${headHtml(ym, 'now', shiftFn)}${sumHtml(items)}${D.reviews && !D.reviews.confirmed && items.some(x => x.group === 'B' && x.steps && x.steps[1].state !== 'done') ? '<div class="jst" style="margin-bottom:12px"><div class="bpending"><b>実績未確定</b>　他社が管理する児童の総費用額は、実績の確定後に表示します。</div></div>' : ''}${sec('A', 'レオが管理')}${sec('B', '他社が管理')}${sec('none', '管理なし')}</div>`;
  }
  g.jstMore = function (key, what) {
    const x = LAST.items.find(i => i.key === key), el = document.getElementById('jst_m_' + key); if (!x || !el) return;
    if (what === 'cost') { el.classList.remove('red'); el.innerHTML = moreCost(x.review ? x.review.base : x.cost); el.hidden = !el.hidden; }
  };
  g.jstAct = function (key) {
    const x = LAST.items.find(i => i.key === key); if (!x || !x.btn) return;
    const a = x.btn.act, ym = LAST.ym;
    if (a.t === 'send') return g.leoJoganSend.open(x.child, ym);
    if (a.t === 'uke') { location.hash = `#leo/jogan_uke?ym=${ym}&child=${encodeURIComponent(x.child)}`; return; }
    if (a.t === 'proxy') { location.hash = `#leo/jogan_uke?ym=${ym}${a.office ? '&proxy=' + a.office : ''}`; return; }
    if (a.t === 'jippi') { location.hash = '#leo/jippi'; return; }
    if (a.t === 'tanto') { location.hash = '#leo/jogan_list?tab=tanto'; return; }
    if (a.t === 'ask') { const el = document.getElementById('jst_m_' + key); if (el) { el.classList.add('red'); el.innerHTML = moreAsk(x.askList || []); el.hidden = false; el.scrollIntoView({ block: 'nearest' }); } }
  };
  // 送信画面を閉じたら工程を読み直す
  g.LEO_JG_STEPS = Object.assign(g.LEO_JG_STEPS, { view, css, tabsHtml, headHtml, load, monthItems, last: () => LAST });
})(typeof window !== 'undefined' ? window : globalThis);
