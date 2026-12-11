// レオ 上限管理 受付所（#leo/jogan_uke）— レオが上限額管理事業所のときだけ使う。
// 他事業所は専用リンク（jogan_uke.html?t=…）で総費用額を入れる。ここは会長・事務・レオ管理者向け：
// 集まり具合／リンクの発行・再発行・無効化と案内文（コピーのみ・送信しない）／番号違いの確認／管理結果の確定と結果票（印刷→PDF）／事業所マスタ。
// 表と関数は supabase/leo_jogan_uke.sql。計算は jogan_uke_lib.js（JGU）。
(function () {
  if (typeof LEO_VIEWS === 'undefined') return;
  const S = { ym: '', open: {}, leoAuto: {}, leoHow: {}, leoAsk: {}, leoCost: {}, msg: '', focus: '', proxy: 0 };
  const D = {};
  const ymAdd = (ym, n) => { const [y, m] = ym.split('-').map(Number), d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  function defYm() { const t = today(); return +t.slice(8, 10) >= 25 ? t.slice(0, 7) : ymAdd(t.slice(0, 7), -1); }
  const rpcSb = (fn, body) => sb('rpc/' + fn, { method: 'POST', body: JSON.stringify(body) });
  const linkUrl = tok => location.origin + location.pathname.replace(/[^/]*$/, '') + 'jogan_uke.html?t=' + tok;
  const fmtAt = t => t ? new Date(t).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
  const encIn = arr => arr.map(v => encodeURIComponent('"' + String(v).replace(/(["\\])/g, '\\$1') + '"')).join(',');

  async function load() {
    const ym = S.ym, prev = ymAdd(ym, -1);
    const [offices, ocs, links, subs, flags, results, kids, infos, conf] = await Promise.all([
      sb('leo_jg_office?order=is_test,sort_no,id'),
      sb('leo_jg_office_child?order=sort_no,id'),
      sb(`leo_jg_link?ym=eq.${ym}&order=id`),
      sb(`leo_jg_sub?ym=in.(${ym},${prev})&select=*,leo_jg_sub_row(*)&order=version`),
      sb(`leo_jg_numflag?ym=eq.${ym}&order=id`),
      sb(`leo_jg_result?ym=eq.${ym}&order=version`),
      sb('leo_children?select=name,jukyusha_no,city_no,cap_monthly,mushouka,kind&order=name'),
      sb('leo_child_info?select=name,guardian_name').catch(() => []),
      // 保護者の実績確認（leo_kakunin）。その月の回答。読めないときは空（画面は「未回答」になる）
      sb(`leo_confirm_links?month=eq.${ym}&select=child,leo_confirmations(confirm,comment,submitted_at)`).catch(() => [])]);
    Object.assign(D, { offices, ocs, links, subs, flags, results, kids, infos, conf, prev });
    await leoAutoAll();
  }
  // レオの総費用額は開いたときに当月の日誌・実績から自動で出す（手入力はしない）。欠けた日は金額に入れず要確認。
  async function leoAutoAll() {
    S.leoAuto = {}; S.leoHow = {}; S.leoAsk = {}; S.leoCost = {};
    if (!(window.leoJoganSend && window.leoJoganSend.leoCostsForMonth)) return;
    const all = await window.leoJoganSend.leoCostsForMonth(S.ym, true);
    resultGroups().forEach(g => {
      const key = (g.test ? 't|' : 'r|') + g.child, c = all[g.child];
      if (!c) { S.leoAsk[key] = ['この月のレオの日誌・実績がありません']; return; }
      S.leoCost[key] = c;
      if ((c.ask || []).length || c.cost == null) { S.leoAsk[key] = (c.ask || []).length ? c.ask : ['レオの金額を出せません']; return; }
      S.leoAuto[key] = c.cost; S.leoHow[key] = c.how;
    });
  }
  // 保護者確認：その月のいちばん新しい回答。相違ありは職員が実績を直して保護者が出し直すまで「直し待ち」
  function confOf(child) {
    const cp = x => String(x || '').replace(/[\s　]/g, '');
    const l = (D.conf || []).find(x => cp(x.child) === cp(child));
    const xs = l ? (l.leo_confirmations || []).slice().sort((a, b) => String(a.submitted_at).localeCompare(String(b.submitted_at))) : [];
    const c = xs[xs.length - 1];
    if (!c) return { st: 'none', label: '保護者確認：未回答', cls: 't-w' };
    if (c.confirm === '相違があります') return { st: 'diff', label: '保護者確認：相違あり（直し待ち）', cls: 't-no', comment: c.comment || '', at: c.submitted_at };
    return { st: 'ok', label: '保護者確認：相違なし', cls: 't-ok', at: c.submitted_at };
  }
  const officeOf = id => D.offices.find(o => o.id === id);
  const kidOf = name => D.kids.find(k => k.name === name) || {};
  function childInfo(oc) {
    const o = officeOf(oc.office_id);
    if (o && o.is_test) return { jno: oc.test_jukyusha_no || '', cap: oc.test_cap || 0, mushouka: !!oc.test_mushouka, city: '000000', guardian: '（見本）', test: true };
    const k = kidOf(oc.child), g = (D.infos || []).find(i => i.name === oc.child) || {};
    return { jno: k.jukyusha_no || '', cap: k.cap_monthly, mushouka: !!k.mushouka, city: k.city_no || '', guardian: g.guardian_name || '', test: false, missing: !k.name };
  }
  const last4 = s => s ? '…' + String(s).slice(-4) : '<span style="color:#b23a2a">番号なし</span>';
  const latestSub = (officeId, ym) => { const xs = D.subs.filter(s => s.office_id === officeId && s.ym === (ym || S.ym)); return xs.length ? xs[xs.length - 1] : null; };
  const rowOf = (sub, ocId) => sub ? (sub.leo_jg_sub_row || []).find(r => r.oc_id === ocId) : null;
  const openFlag = ocId => D.flags.find(f => f.oc_id === ocId && !f.resolved_at);
  const activeLink = officeId => D.links.filter(l => l.office_id === officeId && !l.revoked_at).slice(-1)[0] || null;
  const linkState = l => !l ? ['なし', 't-no'] : (new Date(l.expires_at) < new Date() ? ['期限切れ', 't-no'] : (l.fail_count >= 10 ? ['止まっている（番号の打ち間違い10回）', 't-no'] : ['有効', 't-ok']));
  const latestResult = (child, test) => { const xs = D.results.filter(r => r.child === child && r.is_test === test); return xs.length ? xs[xs.length - 1] : null; };

  // 1行（事業所×児童）の状態
  function rowState(oc) {
    const o = officeOf(oc.office_id), sub = latestSub(o.id), r = rowOf(sub, oc.id), f = openFlag(oc.id);
    const prevSub = latestSub(o.id, D.prev), pr = rowOf(prevSub, oc.id);
    const total = r ? r.total_yen : null, ci = childInfo(oc);
    const warn = total != null ? JGU.warnings(total, pr ? pr.total_yen : null) : [];
    const res = latestResult(oc.child, o.is_test);
    const resLine = res ? res.lines.find(l => l.office_id === String(o.id)) : null;
    let st;
    if (f) st = ['先方から「利用者ではない」と連絡あり', 't-no'];
    else if (total == null) st = [`未提出（締切 ${activeLink(o.id) ? JGU.md(activeLink(o.id).deadline) : '—'}）`, 't-no'];
    else if (res && resLine && resLine.total === total && new Date(res.created_at) >= new Date(sub.submitted_at)) st = ['結果票済', 't-ok'];
    else if (res && resLine) st = ['届いた（結果票の作り直しが要る）', 't-w'];
    else if (warn.length) st = [warn.map(w => JGU.WARN_TEXT[w]).join('・'), 't-w'];
    else st = ['届いた', 't-ok'];
    return { o, sub, r, f, total, ci, warn, st, ichi: total != null ? JGU.ichiwari(total, ci.mushouka) : null };
  }

  function css() {
    return `<style>
      .jgu{--ink:#1d2a3a;--paper:#f6f1e7;--red:#b23a2a;--line:#d8cfbd;--ok:#2f6b4f;color:var(--ink)}
      .jgu .jc{background:#fffdf8;border:1px solid var(--line);border-radius:6px;padding:14px;margin:12px 0;position:relative}
      .jgu .jc h4{margin:0 0 10px;padding-left:10px;border-left:5px solid var(--red);font-size:16px}
      .jgu .stamp{position:absolute;top:10px;right:12px;border:2px solid var(--red);color:var(--red);border-radius:50%;width:58px;height:58px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:bold;transform:rotate(-12deg)}
      .jgu table{width:100%;border-collapse:collapse;font-size:14px}.jgu th,.jgu td{border-bottom:1px solid var(--line);padding:6px 4px;text-align:left;vertical-align:top}
      .jgu th{font-size:12px;color:#667;font-weight:normal}.jgu .n{text-align:right;font-variant-numeric:tabular-nums}
      .jgu .tag{font-size:11.5px;padding:2px 7px;border-radius:10px;display:inline-block}.jgu .t-ok{background:#dcefe4;color:var(--ok)}.jgu .t-no{background:#f6dcd7;color:var(--red)}.jgu .t-w{background:#fff0c2;color:#7a5b00}
      .jgu button.j,.jgu button.jl,.jgu button.jr{width:auto;min-height:0;line-height:1.3}
      .jgu button.j{background:var(--ink);color:#fff;border:0;border-radius:4px;padding:8px 12px;font-size:14px;cursor:pointer;margin:2px 0}
      .jgu button.jl{background:#fff;color:var(--ink);border:1px solid var(--line);border-radius:4px;padding:5px 9px;font-size:13px;cursor:pointer;margin:2px 0}
      .jgu button.jr{background:#fff;color:var(--red);border:1px solid var(--red);border-radius:4px;padding:5px 9px;font-size:13px;cursor:pointer;margin:2px 0}
      .jgu .scroll{overflow-x:auto}.jgu .note{font-size:12.5px;color:#556}
      .jgu textarea{width:100%;box-sizing:border-box;font-size:14px;min-height:16em}.jgu input,.jgu select{font-size:15px;padding:6px;border:1px solid var(--line);border-radius:4px;box-sizing:border-box}
      .jgu .gd{background:#f6f1e7;border:1px dashed var(--line);border-radius:6px;padding:10px;margin:8px 0}
      .jgu td.chg{background:#fff0c2;font-weight:bold}.jgu .test{background:#fff3c4;color:#6b5200;font-size:11px;padding:1px 6px;border-radius:8px}
      .jgu .gd p{margin:6px 0}.jgu input{width:auto;margin:0}.jgu textarea{width:100%}
      @media(min-width:960px){.jgu{font-size:22px}.jgu table{font-size:21px}.jgu th{font-size:17px}.jgu .note{font-size:18px}.jgu small{font-size:17px}
        .jgu .jc h4{font-size:22px}.jgu button.j,.jgu button.jl,.jgu button.jr{font-size:17px;padding:9px 14px}.jgu input,.jgu select,.jgu textarea{font-size:18px}.jgu .tag{font-size:15px}}
      @media(max-width:700px){.jgu .hide-sp{display:none}.jgu th,.jgu td{font-size:13px}}
    </style>`;
  }

  LEO_VIEWS.jogan_uke = async function () {
    { const q = new URLSearchParams((location.hash.split('?')[1]) || '');
      if (/^\d{4}-\d{2}$/.test(q.get('ym') || '')) S.ym = q.get('ym');
      S.focus = q.get('child') || ''; S.proxy = +(q.get('proxy') || 0) || 0;
      if (location.hash.includes('?')) try { history.replaceState(null, '', location.pathname + location.search + '#leo/jogan_uke'); } catch (e) {} }
    if (!S.ym) S.ym = defYm();
    if (DEMO) return '<p>見本モードでは使えません。ログインして開いてください。</p>';
    try { await load(); } catch (e) { return `<p>この画面は会長・事務・レオの管理者だけです。（${esc(e.message)}）</p>`; }
    const [y, m] = S.ym.split('-').map(Number);
    const offices = D.offices.filter(o => o.active);
    const ocsOf = o => D.ocs.filter(c => c.office_id === o.id && c.active);
    // 集まり具合
    const statusRows = offices.flatMap(o => ocsOf(o).map(oc => {
      const s = rowState(oc);
      return `<tr><td>${esc(o.name)}${o.is_test ? ' <span class="test">見本</span>' : ''}</td><td>${last4(s.ci.jno)}<br><small>${esc(oc.child)}</small></td>
        <td>${s.sub && s.total != null ? fmtAt(s.sub.submitted_at) + (s.sub.version > 1 ? `<br><small>第${s.sub.version}版</small>` : '') + (s.sub.source === 'leo_proxy_mail' ? '<br><span class="tag t-w">レオが代理入力（メール受領）</span>' : '') : '—'}${s.sub && s.sub.remarks ? `<br><small style="color:#b23a2a">備考：${esc(s.sub.remarks)}</small>` : ''}</td>
        <td class="n">${s.total != null ? JGU.yen(s.total) : '—'}</td><td class="n">${s.ichi != null ? JGU.yen(s.ichi) + (s.ci.mushouka ? '<br><small>無償化</small>' : '') : '—'}</td>
        <td><span class="tag ${s.st[1]}">${esc(s.st[0])}</span>${s.f ? `<br><small>${esc(s.f.note || '')}</small><br><button class="jr" onclick="jguResolve(${s.f.id})">確かめた</button>` : ''}</td></tr>`;
    })).join('');
    // リンク
    const linkRows = offices.map(o => {
      const l = activeLink(o.id), [ls, lc] = linkState(l), n = ocsOf(o).length;
      return `<tr><td><b>${esc(o.name)}</b>${o.is_test ? ' <span class="test">見本</span>' : ''}<br><small>${esc(o.office_no || '事業所番号なし')}・${n}人<br>開くときの確認：${o.tel ? '電話の下4桁' : '事業所番号'}</small></td>
        <td class="hide-sp"><small>${esc(o.contact_email || 'メール未登録')}</small></td>
        <td><span class="tag ${lc}">${ls}</span>${l ? `<br><small>締切 ${JGU.md(l.deadline)}<br>期限 ${JGU.md(JGU.lastDay(l.expires_at))}<br>${l.opened_at ? '開いた ' + fmtAt(l.opened_at) : 'まだ開かれていない'}</small>` : ''}</td>
        <td style="white-space:nowrap">${o.office_no && n ? `<button class="jl" onclick="jguIssue(${o.id})">${l ? '作り直す' : '発行'}</button>` : '<small class="note">番号と児童を登録すると発行できます</small>'}
          ${n ? `<br><button class="jl" onclick="jguProxy(${o.id})">取り込む（メールで届いた分）</button>` : ''}
          ${l ? `<br><button class="jl" onclick="jguGuide(${o.id})">案内文</button><br><button class="jr" onclick="jguRevoke(${l.id})">無効にする</button>` : ''}</td></tr>`;
    }).join('');
    const ST = window.LEO_JG_STEPS;
    if (S.focus || S.proxy) setTimeout(() => {
      if (S.focus) { const i = resultGroups().findIndex(g => !g.test && g.child === S.focus), el = document.getElementById('jgu_g_' + i); if (el) { el.style.outline = '3px solid #e8833a'; el.scrollIntoView({ block: 'center' }); } S.focus = ''; }
      if (S.proxy) { const id = S.proxy; S.proxy = 0; if (officeOf(id)) window.jguProxy(id); }
    }, 50);
    return `${ST ? `<div class="jst">${ST.css()}${ST.headHtml(S.ym, 'uke', 'jguShift')}</div>` : '<h3>上限管理</h3>'}<div class="jgu sheet-scroll">${css()}
      ${S.msg ? `<div class="jc" style="background:#dcefe4">${S.msg}</div>` : ''}
      <div class="jc"><div class="stamp">${m}月分</div><h4>集まり具合</h4>
        <div class="scroll"><table><tr><th>事業所</th><th>児童</th><th>届いた日</th><th class="n">総費用額</th><th class="n">1割（自動）</th><th>状態</th></tr>${statusRows || '<tr><td colspan="6">事業所が登録されていません（下の事業所マスタで登録）。</td></tr>'}</table></div>
        <div id="jgu_vers">${versionPicker()}</div></div>
      <div class="jc"><h4>リンク</h4>
        <p class="note">締切は翌月3日・リンクは翌月末まで。作り直すと前のリンクは使えません。</p>
        <p><button class="j" onclick="jguIssueAll()">${m}月分の全事業所のリンクをまとめて発行</button></p>
        <div class="scroll"><table><tr><th>事業所</th><th class="hide-sp">宛先</th><th>リンク</th><th></th></tr>${linkRows}</table></div>
        <div id="jgu_guide"></div></div>
      <div class="jc"><h4>結果票を作る</h4>${resultSection()}</div>
      ${masterSection()}
    </div>`;
  };

  // メールで一覧表をくれた事業所の分を、レオが代理入力する（リンクは送らない）。新しい版として積む
  window.jguProxy = async function (id) {
    const o = officeOf(id), ocs = D.ocs.filter(c => c.office_id === id && c.active), rows = [];
    for (const oc of ocs) {
      const v = prompt(`${o.name}／${oc.child}（${last4(childInfo(oc).jno).replace(/<[^>]+>/g, '')}）\n届いた書類の総費用額（円）。載っていなければ空のまま OK`, '');
      if (v === null) return;
      const t = JGU.parseYen(v);
      if (String(v).trim() !== '' && (t == null || Number.isNaN(t))) return alert('金額の形が違います：' + v);
      if (String(v).trim() !== '') rows.push({ oc_id: oc.id, total_yen: t });
    }
    if (!rows.length) return alert('金額が1つもありません。');
    const note = prompt('メモ（例：12/1 メールで受領）', '') ?? '';
    if (!confirm(`${o.name}の${S.ym.replace('-', '年')}月分として、レオが代理入力（メール受領）します。前の版は消えません。よいですか？`)) return;
    try { const v = await rpcSb('leo_jg_proxy_submit', { p_ym: S.ym, p_office_id: id, p_service_kind: o.service_kind, p_rows: rows, p_note: note });
      S.msg = `${o.name}：代理入力を第${v}版として保存しました。`; renderLeoView('jogan_uke');
    } catch (e) { alert('保存できませんでした：' + e.message); }
  };

  // ===== 版の比較（先方の入力） =====
  function versionPicker() {
    const offs = D.offices.filter(o => D.subs.some(s => s.office_id === o.id && s.ym === S.ym));
    if (!offs.length) return '';
    return `<p style="margin-top:10px"><b>送られてきた版を見る・比べる：</b><select id="jgu_vo" onchange="jguShowVers()"><option value="">事業所を選ぶ</option>${offs.map(o => `<option value="${o.id}">${esc(o.name)}（${D.subs.filter(s => s.office_id === o.id && s.ym === S.ym).length}版）</option>`).join('')}</select></p><div id="jgu_vbox"></div>`;
  }
  window.jguShowVers = function () {
    const id = +$('jgu_vo').value, box = $('jgu_vbox'); if (!id) { box.innerHTML = ''; return; }
    const subs = D.subs.filter(s => s.office_id === id && s.ym === S.ym), ocs = D.ocs.filter(c => c.office_id === id);
    const head = subs.map(s => `<th class="n">第${s.version}版<br><small>${fmtAt(s.submitted_at)}</small></th>`).join('');
    const body = ocs.map(oc => `<tr><td>${last4(childInfo(oc).jno)}</td>${subs.map((s, i) => { const r = rowOf(s, oc.id), p = i ? rowOf(subs[i - 1], oc.id) : null, v = r ? r.total_yen : null, pv = p ? p.total_yen : null;
      return `<td class="n ${i && v !== pv ? 'chg' : ''}">${JGU.yen(v)}${r && r.num_wrong ? '<br><small>利用者ではない</small>' : ''}</td>`; }).join('')}</tr>`).join('');
    const meta = (k, lab) => `<tr><td>${lab}</td>${subs.map((s, i) => `<td class="n ${i && s[k] !== subs[i - 1][k] ? 'chg' : ''}"><small>${esc(s[k])}</small></td>`).join('')}</tr>`;
    box.innerHTML = `<div class="scroll"><table><tr><th>受給者証</th>${head}</tr>${body}${meta('service_kind', 'サービス種類')}${meta('contact', '連絡先')}${meta('remarks', '備考')}</table></div><p class="note">黄色が前の版から変わった所です。どの版も消さずに残っています。</p>`;
  };

  // ===== 管理結果 =====
  function resultGroups() {
    const g = {};
    D.ocs.filter(c => c.active).forEach(oc => {
      const o = officeOf(oc.office_id); if (!o || !o.active) return;
      const k = (o.is_test ? 't|' : 'r|') + oc.child;
      (g[k] = g[k] || { child: oc.child, test: o.is_test, items: [] }).items.push(oc);
    });
    return Object.values(g);
  }
  function groupCalc(gr) {
    const ci = childInfo(gr.items[0]), others = [], problems = [];
    gr.items.forEach(oc => {
      const s = rowState(oc);
      if (s.f) problems.push(`${s.o.name}：「利用者ではない」連絡の確認待ち`);
      else if (s.total == null) problems.push(`${s.o.name}：未提出`);
      else others.push({ office_id: s.o.id, office_no: s.o.office_no, name: s.o.name, total: s.total });
    });
    if (ci.cap == null || ci.cap === '') problems.push('上限月額が台帳（利用者情報）にありません');
    if (!ci.jno) problems.push('受給者証番号が台帳にありません');
    return { ci, others, problems };
  }
  function resultSection() {
    const groups = resultGroups();
    if (!groups.length) return '<p class="note">対象の児童がいません。</p>';
    const rows = groups.map((gr, i) => {
      const { ci, others, problems } = groupCalc(gr), res = latestResult(gr.child, gr.test), key = (gr.test ? 't|' : 'r|') + gr.child;
      const auto = S.leoAuto[key], ask = S.leoAsk[key] || [], cc = S.leoCost[key];
      if (ask.length) problems.push('レオの金額 要確認（' + ask.join('／') + '）');
      const leoT = auto != null ? Number(auto) : null;
      let prev = '';
      if (!problems.length && leoT != null) {
        const c = JGU.calc({ cap: ci.cap, mushouka: ci.mushouka, leo: { total: leoT }, others });
        prev = `<div class="scroll"><table><tr><th>項番</th><th>事業所</th><th class="n">総費用額</th><th class="n">負担額</th><th class="n">管理後</th></tr>${c.lines.map(l => `<tr><td>${l.no}</td><td>${esc(l.name)}</td><td class="n">${JGU.yen(l.total)}</td><td class="n">${JGU.yen(l.burden)}</td><td class="n"><b>${JGU.yen(l.after)}</b></td></tr>`).join('')}</table></div>
          <p>管理結果：<b>${esc(JGU.KIND_SHORT[c.kind])}</b>　<button class="j" onclick="jguSave(${i})">${!gr.test && confOf(gr.child).st === 'diff' ? '⚠ 保護者確認が相違あり　' : ''}確定して結果票を作る${res ? '（新しい版）' : ''}</button></p>`;
      }
      const vers = D.results.filter(r => r.child === gr.child && r.is_test === gr.test), cf = gr.test ? { st: 'test' } : confOf(gr.child);
      return `<div class="gd" id="jgu_g_${i}"><b>${esc(gr.child)}</b>${gr.test ? ' <span class="test">見本</span>' : `　<span class="tag ${cf.cls}">${cf.label}</span>`}${cf.st === 'diff' ? `<div class="jc" style="background:#fbe9e6;margin:6px 0;padding:6px 10px"><small>保護者の書いた相違点（${fmtAt(cf.at)}）：${esc(cf.comment || '（記入なし）')}<br>実績を直してから確定してください。</small></div>` : ''}　${last4(ci.jno)}　上限月額 ${ci.cap != null ? JGU.yen(ci.cap) + '円' : '—'}${ci.mushouka ? '　<span class="tag t-w">無償化</span>' : ''}
        <p style="margin:6px 0">レオの総費用額：<b>${leoT != null ? JGU.yen(leoT) + '円' : '—'}</b>${cc && cc.c && leoT != null ? `　<small class="note">利用 ${cc.c.use}日・欠席時対応 ${cc.c.absn}回・送迎 ${cc.c.trips}回＝${cc.c.units.toLocaleString()}単位 × 10.36円</small>` : ''}</p>
        ${problems.length ? `<p class="note" style="color:#b23a2a">まだ確定できません：${problems.map(esc).join('／')}</p>` : ''}${prev}
        ${vers.length ? `<p class="note">確定した版：${vers.map(r => `<button class="jl" onclick="jguSheet(${r.id})">第${r.version}版（${fmtAt(r.created_at)}・結果${r.result_kind}${r.provisional ? '・見込み' : ''}）</button>`).join(' ')}${vers.length > 1 ? ` <button class="jl" onclick="jguCmpRes('${esc(gr.child)}',${gr.test})">前の版と比べる</button>` : ''}</p>` : ''}
        <div id="jgu_rc_${i}"></div></div>`;
    }).join('');
    return rows;
  }
  window.jguLeoAuto = async function () { await leoAutoAll(); renderLeoView('jogan_uke'); };
  window.jguSave = async function (i) {
    const gr = resultGroups()[i], { ci, others, problems } = groupCalc(gr), key = (gr.test ? 't|' : 'r|') + gr.child;
    const v = S.leoAuto[key] != null ? Number(S.leoAuto[key]) : null;
    if (problems.length || (S.leoAsk[key] || []).length || v == null || Number.isNaN(v)) return alert('まだ確定できません。');
    const c = JGU.calc({ cap: ci.cap, mushouka: ci.mushouka, leo: { total: v }, others });
    const source = 'auto';
    const cf = gr.test ? { st: 'ok' } : confOf(gr.child);
    if (cf.st === 'diff' && !confirm(`${gr.child}：保護者から「相違があります」と返ってきています（直し待ち）。\n相違点：${cf.comment || '（記入なし）'}\n\n実績を直さないまま確定しますか？`)) return;
    if (!confirm(`${gr.child}：管理結果 ${c.kind}、レオ ${JGU.yen(v)}円で確定します。先方の画面にも出ます。よいですか？`)) return;
    const sheet = { ym: S.ym, city_no: ci.city, jukyusha_no: ci.jno, guardian: ci.guardian, child: gr.child, cap: c.cap, kind: c.kind,
      lines: c.lines, sumTotal: c.sumTotal, sumBurden: c.sumBurden, sumAfter: c.sumAfter, made_on: today() };
    try {
      const ver = await rpcSb('leo_jg_save_result', { p_ym: S.ym, p_child: gr.child, p_kind: c.kind, p_cap: c.cap, p_leo_total: v, p_leo_source: source, p_lines: c.lines, p_sheet: sheet, p_is_test: gr.test });
      S.msg = `${esc(gr.child)}の結果票（第${ver}版）を作りました。「第${ver}版」を押すと結果票が開きます（印刷→PDFに保存）。`;
      renderLeoView('jogan_uke');
    } catch (e) { alert(e.message); }
  };
  // 実費画面「上限額管理結果を反映」から使う（leo_jippi.js）。その月のレオが管理する子のうち、他の事業所の金額がそろった子の結果票を、
  // 「確定して結果票を作る」と同じ計算・同じ保存（leo_jg_save_result）で作る。最新の版と同じ内容なら作らない。見本（テスト事業所）は対象外。
  // 戻り値：{ made:[{child,version,kind}], same:[child], skip:[{child,reason}] }。保護者確認が「相違あり」の子は作らずに skip に入れる
  window.jguAutoResults = async function (ym) {
    const keep = S.ym, out = { made: [], same: [], skip: [] };
    const sameLines = (a, b) => Array.isArray(a) && a.length === b.length && b.every((l, i) => String(a[i].office_id) === String(l.office_id) && Number(a[i].total) === Number(l.total) && Number(a[i].after) === Number(l.after));
    S.ym = ym;
    try {
      await load();
      for (const gr of resultGroups()) {
        if (gr.test) continue;
        const { ci, others, problems } = groupCalc(gr), key = 'r|' + gr.child, ask = S.leoAsk[key] || [];
        if (ask.length === 1 && ask[0] === 'この月のレオの日誌・実績がありません') continue;   // この月にレオを使っていない
        ask.forEach(a => problems.push('レオの金額 要確認（' + a + '）'));
        const v = S.leoAuto[key] != null ? Number(S.leoAuto[key]) : null;
        if ((v == null || Number.isNaN(v)) && !problems.length) problems.push('レオの総費用額が出せません');
        if (confOf(gr.child).st === 'diff') problems.push('保護者確認が「相違あり」（直し待ち）');
        if (problems.length) { out.skip.push({ child: gr.child, reason: problems.join('／') }); continue; }
        const c = JGU.calc({ cap: ci.cap, mushouka: ci.mushouka, leo: { total: v }, others });
        const last = latestResult(gr.child, false);
        if (last && !last.provisional && Number(last.result_kind) === Number(c.kind) && sameLines(last.lines, c.lines)) { out.same.push(gr.child); continue; }
        const sheet = { ym, city_no: ci.city, jukyusha_no: ci.jno, guardian: ci.guardian, child: gr.child, cap: c.cap, kind: c.kind,
          lines: c.lines, sumTotal: c.sumTotal, sumBurden: c.sumBurden, sumAfter: c.sumAfter, made_on: today() };
        const ver = await rpcSb('leo_jg_save_result', { p_ym: ym, p_child: gr.child, p_kind: c.kind, p_cap: c.cap, p_leo_total: v, p_leo_source: 'auto', p_lines: c.lines, p_sheet: sheet, p_is_test: false });
        out.made.push({ child: gr.child, version: ver, kind: c.kind });
      }
    } finally { S.ym = keep; }
    return out;
  };
  window.jguSheet = function (id) { const r = D.results.find(x => x.id === id); if (r) JGU.openSheet({ ...r.sheet, version: r.version }); };
  window.jguCmpRes = function (child, test) {
    const vs = D.results.filter(r => r.child === child && r.is_test === test), a = vs[vs.length - 2], b = vs[vs.length - 1];
    const i = resultGroups().findIndex(g => g.child === child && g.test === test), box = $('jgu_rc_' + i);
    box.innerHTML = `<div class="scroll"><table><tr><th>事業所</th><th class="n">総費用（第${a.version}版）</th><th class="n">管理後</th><th class="n">総費用（第${b.version}版）</th><th class="n">管理後</th></tr>
      ${b.lines.map(l => { const o = a.lines.find(x => x.office_id === l.office_id) || {}; return `<tr><td>${esc(l.name)}</td><td class="n">${JGU.yen(o.total)}</td><td class="n">${JGU.yen(o.after)}</td><td class="n ${o.total !== l.total ? 'chg' : ''}">${JGU.yen(l.total)}</td><td class="n ${o.after !== l.after ? 'chg' : ''}">${JGU.yen(l.after)}</td></tr>`; }).join('')}
      <tr><td>管理結果</td><td></td><td class="n">${a.result_kind}</td><td></td><td class="n ${a.result_kind !== b.result_kind ? 'chg' : ''}">${b.result_kind}</td></tr></table></div>`;
  };

  // ===== リンク =====
  window.jguShift = d => { S.ym = ymAdd(S.ym, d); S.msg = ''; S.open = {}; renderLeoView('jogan_uke'); };
  window.jguIssueAll = async function () {
    const [, m] = S.ym.split('-').map(Number);
    if (!confirm(`${m}月分のリンクを、全事業所（見本を除く）まとめて発行します。すでにあるリンクは作り直しになり、前のリンクは使えなくなります。よいですか？`)) return;
    try { const n = await rpcSb('leo_jg_issue', { p_ym: S.ym, p_office_ids: null }); S.msg = `${n}事業所のリンクを発行しました。各事業所の「案内文」からコピーして送ってください（ここからは送りません）。`; renderLeoView('jogan_uke'); }
    catch (e) { alert(e.message); }
  };
  window.jguIssue = async function (id) {
    const o = officeOf(id), had = activeLink(id);
    if (had && !confirm(`${o.name}のリンクを作り直します。前のリンクは使えなくなります。よいですか？`)) return;
    try { await rpcSb('leo_jg_issue', { p_ym: S.ym, p_office_ids: [id] }); S.msg = `${esc(o.name)}のリンクを${had ? '作り直し' : '発行し'}ました。`; await renderLeoView('jogan_uke'); jguGuide(id); }
    catch (e) { alert(e.message); }
  };
  window.jguRevoke = async function (linkId) {
    if (!confirm('このリンクを無効にします。先方は開けなくなります。よいですか？')) return;
    try { await rpcSb('leo_jg_revoke', { p_link_id: linkId }); S.msg = 'リンクを無効にしました。'; renderLeoView('jogan_uke'); } catch (e) { alert(e.message); }
  };
  window.jguGuide = function (id) {
    const o = officeOf(id), l = activeLink(id); if (!l) return;
    const g = JGU.guide({ ym: S.ym, officeName: o.name, contactName: o.contact_name, email: o.contact_email, url: linkUrl(l.token), deadline: l.deadline, expiresAt: l.expires_at, byTel: !!o.tel });
    const box = $('jgu_guide');
    box.innerHTML = `<div class="gd" id="jgu_gd"><b>${esc(o.name)}への案内文</b>（送信はしません。コピーして使ってください）
      <p style="margin:6px 0">宛先：<b>${esc(g.to || 'メール未登録（事業所マスタで登録）')}</b> <button class="jl" onclick="jguCopy('to')">コピー</button></p>
      <p style="margin:6px 0">件名：${esc(g.subject)} <button class="jl" onclick="jguCopy('su')">コピー</button></p>
      <textarea id="jgu_body" rows="18" style="height:auto;min-height:22em" readonly>${esc(g.body)}</textarea>
      <p><button class="j" onclick="jguCopy('body')">本文をコピー</button> <button class="jl" onclick="jguCopy('url')">リンクだけコピー</button> <span id="jgu_cp" class="note"></span></p></div>`;
    box.dataset.to = g.to; box.dataset.su = g.subject; box.dataset.url = linkUrl(l.token);
    box.scrollIntoView({ behavior: 'smooth' });
  };
  window.jguCopy = async function (k) {
    const box = $('jgu_guide'), t = k === 'body' ? $('jgu_body').value : box.dataset[k] || '';
    try { await navigator.clipboard.writeText(t); $('jgu_cp').textContent = 'コピーしました'; }
    catch (e) { const ta = $('jgu_body'); ta.focus(); ta.select(); $('jgu_cp').textContent = 'コピーできないときは本文を選んでコピーしてください'; }
  };
  window.jguResolve = async function (id) {
    const note = prompt('受給者証の実物・写しで番号を確かめましたか？　確かめた内容を書いてください（台帳の番号を直したときは、利用者情報で直してから押してください）。', '');
    if (note === null) return;
    try { await rpcSb('leo_jg_resolve', { p_flag_id: id, p_note: note }); S.msg = '「利用者ではない」の連絡を確かめ済みにしました。この行は計算に使えます。'; renderLeoView('jogan_uke'); } catch (e) { alert(e.message); }
  };

  // ===== 事業所マスタ =====
  function masterSection() {
    const kidsOpt = D.kids.map(k => k.name);
    const list = D.offices.map(o => {
      const cs = D.ocs.filter(c => c.office_id === o.id && c.active).map(c => c.child);
      return `<tr style="${o.active ? '' : 'opacity:.6'}"><td><b>${esc(o.name)}</b>${o.is_test ? ' <span class="test">見本</span>' : ''}<br><small>${esc(o.office_no || '番号未登録')}・${esc(o.service_kind)}<br>電話 ${esc(o.tel || '未登録')}</small></td>
        <td class="hide-sp"><small>${esc(o.contact_name || '')}<br>${esc(o.contact_email || 'メール未登録')}</small></td><td><small>${cs.map(esc).join('、') || '—'}</small></td>
        <td>${o.is_test ? '' : `<button class="jl" onclick="jguEdit(${o.id})">直す</button>`}</td></tr>`;
    }).join('');
    return `<details class="jc" id="jgu_master"><summary style="cursor:pointer;font-weight:bold">事業所マスタ（相手事業所・電話・担当者メール・対象児童）</summary>
      <p class="note">事業所番号は先方から届いた書類の番号を正としてください。リンクを開いた人に、この番号を入れてもらって確かめます。</p>
      <p><button class="jl" onclick="jguEdit(0)">＋ 事業所を追加</button> <button class="jl" onclick="jguImport()">旧マスタ（レオが管理）から取り込む</button></p>
      <div id="jgu_edit"></div>
      <div class="scroll"><table><tr><th>事業所</th><th class="hide-sp">担当者</th><th>対象児童</th><th></th></tr>${list}</table></div>
      <datalist id="jgu_kids">${kidsOpt.map(n => `<option value="${esc(n)}">`).join('')}</datalist></details>`;
  }
  window.jguEdit = function (id) {
    const o = id ? officeOf(id) : { name: '', office_no: '', service_kind: '放課後等デイサービス', contact_name: '', contact_email: '', active: true, sort_no: (D.offices.length + 1) };
    const cs = id ? D.ocs.filter(c => c.office_id === id && c.active).map(c => c.child) : [];
    const kinds = [...new Set([o.service_kind, ...JGU.KINDS])].map(k => `<option${k === o.service_kind ? ' selected' : ''}>${esc(k)}</option>`).join('');
    $('jgu_edit').innerHTML = `<div class="gd"><b>${id ? '事業所を直す' : '事業所を追加'}</b>
      <p>事業所名<br><input id="je_name" maxlength="200" value="${esc(o.name)}" style="width:100%"></p>
      <p>事業所番号（10桁）<br><input id="je_no" inputmode="numeric" maxlength="10" value="${esc(o.office_no || '')}"></p>
      <p>事業所の電話番号（先方がリンクを開くとき、下4桁を入れてもらいます。空なら事業所番号で確かめます）<br><input id="je_tel" inputmode="tel" maxlength="13" value="${esc(o.tel || '')}" placeholder="例 059-000-0000"></p>
      <p>サービス種類（先方の画面の初期値）<br><select id="je_kind">${kinds}</select></p>
      <p>担当者名<br><input id="je_cn" maxlength="100" value="${esc(o.contact_name || '')}"></p>
      <p>担当者のメールアドレス（案内文の宛先）<br><input id="je_em" type="email" maxlength="200" value="${esc(o.contact_email || '')}" style="width:100%"></p>
      <p>対象児童（レオの台帳の名前・1行に1人）<br><textarea id="je_kids" style="min-height:5em" placeholder="例 児童の名前">${esc(cs.join('\n'))}</textarea><small class="note">台帳にある名前：${D.kids.length}人。名前は利用者情報と同じ表記で。</small></p>
      <p><label><input type="checkbox" id="je_act" ${o.active ? 'checked' : ''}> 使う（外すとリンク発行と集計から外れます。データは残ります）</label></p>
      <p><button class="j" onclick="jguSaveOffice(${id || 0})">保存</button> <button class="jl" onclick="$('jgu_edit').innerHTML=''">やめる</button></p></div>`;
    $('jgu_master').open = true;
  };
  window.jguSaveOffice = async function (id) {
    const no = $('je_no').value.trim(), em = $('je_em').value.trim(), name = $('je_name').value.trim();
    if (!name) return alert('事業所名を入れてください。');
    if (no && !/^\d{10}$/.test(no)) return alert('事業所番号は10桁の数字です。');
    const tel = $('je_tel').value.trim().replace(/[０-９－]/g, c => c === '－' ? '-' : String.fromCharCode(c.charCodeAt(0) - 0xfee0));
    if (tel && !/^[0-9-]{10,13}$/.test(tel)) return alert('電話番号は数字とハイフンで入れてください（例 059-000-0000）。');
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return alert('メールアドレスの形が違います。');
    const kids = [...new Set($('je_kids').value.split(/\n/).map(s => s.trim()).filter(Boolean))];
    const unknown = kids.filter(k => !D.kids.some(x => x.name === k));
    if (unknown.length) return alert('台帳（利用者情報）に無い名前があります：' + unknown.join('、'));
    const body = { name, office_no: no || null, service_kind: $('je_kind').value, contact_name: $('je_cn').value.trim() || null, contact_email: em || null, tel: tel || null, active: $('je_act').checked, updated_at: new Date().toISOString() };
    try {
      let oid = id;
      if (id) await sb(`leo_jg_office?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(body) });
      else { const r = await sb('leo_jg_office', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ ...body, sort_no: D.offices.length + 1 }) }); oid = r[0].id; }
      const cur = D.ocs.filter(c => c.office_id === oid);
      for (const c of cur) if (c.active !== kids.includes(c.child)) await sb(`leo_jg_office_child?id=eq.${c.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ active: kids.includes(c.child) }) });
      const add = kids.filter(k => !cur.some(c => c.child === k)).map((k, i) => ({ office_id: oid, child: k, sort_no: i + 1 }));
      if (add.length) await sb('leo_jg_office_child', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(add) });
      S.msg = '事業所マスタを保存しました。'; renderLeoView('jogan_uke');
    } catch (e) { alert('保存できませんでした：' + e.message + '（同じ事業所番号がすでにあるかもしれません）'); }
  };
  window.jguImport = async function () {
    try {
      const ms = await sb('leo_jogan_master?side=eq.レオが管理&active=eq.true&order=sort_no');
      const by = {}; ms.forEach(m => (by[m.partner_name] = by[m.partner_name] || { email: m.partner_email, kids: [] }).kids.push(m.child));
      // 名前が同じ事業所があるか、児童がもう全員どこかの事業所につながっていれば取り込まない
      // （台帳は児童1人に相手先1つなので、分けた事業所・足した事業所を取り込みで元に戻さないため）
      const cp0 = x => String(x || '').replace(/[\s　]/g, ''), real = new Set(D.offices.filter(o => !o.is_test).map(o => o.id));
      const linked = k => D.ocs.some(c => c.active && real.has(c.office_id) && cp0(c.child) === cp0(k));
      const names = Object.keys(by).filter(n => !D.offices.some(o => o.name === n) && !by[n].kids.every(linked));
      if (!names.length) return alert('取り込む事業所はありません（同じ名前の事業所があるか、児童はもうどこかの事業所につながっています）。');
      if (!confirm(`次の${names.length}事業所を取り込みます（事業所番号は空のまま。先方の書類を見て入れてください）：\n${names.join('\n')}`)) return;
      for (const n of names) {
        const r = await sb('leo_jg_office', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ name: n, contact_email: by[n].email || null, sort_no: D.offices.length + 1 }) });
        const cp = x => String(x || '').replace(/[\s　]/g, ''), kids = by[n].kids.map(k => (D.kids.find(x => cp(x.name) === cp(k)) || {}).name).filter(Boolean);
        if (kids.length) await sb('leo_jg_office_child', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(kids.map((k, i) => ({ office_id: r[0].id, child: k, sort_no: i + 1 }))) });
      }
      S.msg = `${names.length}事業所を取り込みました。事業所番号とサービス種類を入れてください。`; renderLeoView('jogan_uke');
    } catch (e) { alert(e.message); }
  };
})();
