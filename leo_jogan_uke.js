// レオ 上限管理 受付所（#leo/jogan_uke）— レオが上限額管理事業所のとき＋他社管理の結果票入力に使う。
// 他事業所は専用リンク（jogan_uke.html?t=…）で総費用額を入れる。ここは会長・事務・レオ管理者・請求担当向け：
// メールで届いた一覧表の代理入力／事業所番号の追加／他社が管理する子の結果票入力／集まり具合／リンク発行・案内文／結果票づくり／事業所マスタ。
// 表と関数は supabase/leo_jogan_uke.sql・leo_jogan_portal_only.sql。計算は jogan_uke_lib.js（JGU）。
(function () {
  if (typeof LEO_VIEWS === 'undefined') return;
  const S = { ym: '', open: {}, leoAuto: {}, leoHow: {}, leoAsk: {}, leoCost: {}, msg: '', focus: '', proxy: 0, receive: '', addingOffice: false };
  const D = {};
  let DEMO_STATE = null;
  const ymAdd = (ym, n) => { const [y, m] = ym.split('-').map(Number), d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  function defYm() { const t = today(); return +t.slice(8, 10) >= 25 ? t.slice(0, 7) : ymAdd(t.slice(0, 7), -1); }
  const rpcSb = (fn, body) => sb('rpc/' + fn, { method: 'POST', body: JSON.stringify(body) });
  const linkUrl = tok => location.origin + location.pathname.replace(/[^/]*$/, '') + 'jogan_uke.html?t=' + tok;
  const fmtAt = t => t ? new Date(t).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
  const ocActiveIn = (c, ym) => !!c && c.active !== false && (!ym || ((!c.from_ym || c.from_ym <= ym) && (!c.to_ym || c.to_ym >= ym)));

  function initDemo(ym) {
    if (DEMO_STATE && DEMO_STATE.ym === ym) return DEMO_STATE;
    const prev = ymAdd(ym, -1);
    DEMO_STATE = {
      ym, prev,
      offices: [
        { id: 101, office_no: '2450200101', name: 'ひだまり学園', service_kind: '放課後等デイサービス', contact_name: '', contact_email: '', active: true, is_test: false, sort_no: 1 },
        { id: 102, office_no: '2450200102', name: 'ひだまり学園', service_kind: '保育所等訪問支援', contact_name: '', contact_email: '', active: true, is_test: false, sort_no: 2 }
      ],
      ocs: [
        { id: 201, office_id: 101, child: '森 ゆうと', active: true, sort_no: 1, from_ym: null, to_ym: null },
        { id: 202, office_id: 101, child: '北川 みお', active: true, sort_no: 2, from_ym: null, to_ym: null },
        { id: 203, office_id: 102, child: '北川 みお', active: true, sort_no: 1, from_ym: ym, to_ym: null },
        { id: 204, office_id: 102, child: '青木 はる', active: true, sort_no: 2, from_ym: ym, to_ym: null }
      ],
      links: [],
      subs: [
        { id: 301, ym: prev, office_id: 101, version: 1, service_kind: '放課後等デイサービス', contact: 'レオが代理入力（メール受領）', source: 'leo_proxy_mail', submitted_at: prev + '-28T09:00:00Z', leo_jg_sub_row: [{ oc_id: 201, child: '森 ゆうと', total_yen: 40362 }, { oc_id: 202, child: '北川 みお', total_yen: 10297 }] },
        { id: 302, ym, office_id: 101, version: 1, service_kind: '放課後等デイサービス', contact: 'レオが代理入力（メール受領）', source: 'leo_proxy_mail', received_note: '12/28 メールで受領', submitted_at: ym + '-28T09:30:00Z', leo_jg_sub_row: [{ oc_id: 201, child: '森 ゆうと', total_yen: 41077 }] }
      ],
      flags: [],
      results: [],
      kids: [
        { name: '森 ゆうと', jukyusha_no: '2400001234', city_no: '242021', cap_monthly: 4600, mushouka: false, kind: '放デイ' },
        { name: '北川 みお', jukyusha_no: '2400005678', city_no: '242021', cap_monthly: 4600, mushouka: false, kind: '放デイ' },
        { name: '青木 はる', jukyusha_no: '2400009012', city_no: '242021', cap_monthly: 4600, mushouka: false, kind: '放デイ' },
        { name: '佐々木 いつき', jukyusha_no: '2400003456', city_no: '242021', cap_monthly: 4600, mushouka: false, kind: '放デイ' }
      ],
      infos: [],
      conf: [],
      kanriB: [
        { child: '佐々木 いつき', pattern: 'B', kanri_office_name: 'さくら学園', kanri_office_no: '2450200999', active: true, sort_no: 1 }
      ],
      kmonths: []
    };
    return DEMO_STATE;
  }

  async function load() {
    const ym = S.ym, prev = ymAdd(ym, -1);
    if (DEMO) {
      Object.assign(D, initDemo(ym));
      S.leoAuto = { 'r|森 ゆうと': 22905, 'r|北川 みお': 18400, 'r|青木 はる': 15200 };
      S.leoAsk = {}; S.leoHow = {}; S.leoCost = {};
      return;
    }
    const [offices, ocs, links, subs, flags, results, kids, infos, conf, kanriB, kmonths] = await Promise.all([
      sb('leo_jg_office?order=is_test,sort_no,id'),
      sb('leo_jg_office_child?order=sort_no,id'),
      sb(`leo_jg_link?ym=eq.${ym}&order=id`),
      sb(`leo_jg_sub?ym=in.(${ym},${prev})&select=*,leo_jg_sub_row(*)&order=version`),
      sb(`leo_jg_numflag?ym=eq.${ym}&order=id`),
      sb(`leo_jg_result?ym=eq.${ym}&order=version`),
      sb('leo_children?select=name,jukyusha_no,city_no,cap_monthly,mushouka,kind&order=name'),
      sb('leo_child_info?select=name,guardian_name,left_on').catch(() => []),
      sb(`leo_confirm_links?month=eq.${ym}&select=child,leo_confirmations(confirm,comment,submitted_at)`).catch(() => []),
      sb('leo_jg_kanri?pattern=eq.B&active=eq.true&order=sort_no,child').catch(() => []),
      sb(`leo_jg_kanri_month?ym=eq.${ym}&order=child`).catch(() => [])
    ]);
    Object.assign(D, { offices, ocs, links, subs, flags, results, kids, infos, conf, kanriB: kanriB || [], kmonths: kmonths || [], prev });
    await leoAutoAll();
  }
  // レオの総費用額は開いたときに当月の日誌・実績から自動で出す（手入力はしない）。欠けた日は金額に入れず要確認。
  async function leoAutoAll() {
    S.leoAuto = {}; S.leoHow = {}; S.leoAsk = {}; S.leoCost = {};
    if (DEMO || !(window.leoJoganSend && window.leoJoganSend.leoCostsForMonth)) return;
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
  const ocsForMonth = officeId => D.ocs.filter(c => c.office_id === officeId && ocActiveIn(c, S.ym));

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
    return { o, sub, r, f, total, prevTotal: pr ? pr.total_yen : null, ci, warn, st, ichi: total != null ? JGU.ichiwari(total, ci.mushouka) : null };
  }

  function css() {
    return `<style>
      .jgu{--ink:#1d2a3a;--paper:#f6f1e7;--red:#b23a2a;--line:#d8cfbd;--ok:#2f6b4f;color:var(--ink)}
      .jgu .jc{background:#fffdf8;border:1px solid var(--line);border-radius:8px;padding:16px;margin:12px 0;position:relative}
      .jgu .jc h4{margin:0 0 10px;padding-left:10px;border-left:5px solid var(--red);font-size:16px}
      .jgu .stamp{position:absolute;top:10px;right:12px;border:2px solid var(--red);color:var(--red);border-radius:50%;width:58px;height:58px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:bold;transform:rotate(-12deg)}
      .jgu table{width:100%;border-collapse:collapse;font-size:14px}.jgu th,.jgu td{border-bottom:1px solid var(--line);padding:8px 6px;text-align:left;vertical-align:middle}
      .jgu th{font-size:12px;color:#667;font-weight:normal}.jgu .n{text-align:right;font-variant-numeric:tabular-nums}
      .jgu .tag{font-size:11.5px;padding:2px 8px;border-radius:10px;display:inline-block;white-space:nowrap}.jgu .t-ok{background:#dcefe4;color:var(--ok)}.jgu .t-no{background:#f6dcd7;color:var(--red)}.jgu .t-w{background:#fff0c2;color:#7a5b00}.jgu .t-b{background:#e7effb;color:#274c77}
      .jgu button.j,.jgu button.jl,.jgu button.jr,.jgu button.jgo{width:auto;min-height:0;line-height:1.3}
      .jgu button.j{background:var(--ink);color:#fff;border:0;border-radius:6px;padding:8px 14px;font-size:14px;cursor:pointer;margin:2px 0;font-weight:700}
      .jgu button.jgo{background:var(--red);color:#fff;border:0;border-radius:6px;padding:9px 16px;font-size:14px;cursor:pointer;margin:2px 0;font-weight:700}
      .jgu button.jl{background:#fff;color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:6px 12px;font-size:13px;cursor:pointer;margin:2px 0;font-weight:600}
      .jgu button.jr{background:#fff;color:var(--red);border:1px solid var(--red);border-radius:6px;padding:5px 10px;font-size:13px;cursor:pointer;margin:2px 0}
      .jgu .scroll{overflow-x:auto}.jgu .note{font-size:12.5px;color:#556;margin:4px 0}
      .jgu textarea{width:100%;box-sizing:border-box;font-size:14px;min-height:16em}.jgu input,.jgu select{font-size:15px;padding:7px 9px;border:1px solid #b9b09e;border-radius:6px;box-sizing:border-box;background:#fff;color:var(--ink)}
      .jgu .gd{background:#f6f1e7;border:1px dashed var(--line);border-radius:8px;padding:12px;margin:10px 0}
      .jgu td.chg{background:#fff0c2;font-weight:bold}.jgu .test{background:#fff3c4;color:#6b5200;font-size:11px;padding:1px 6px;border-radius:8px}
      .jgu .gd p{margin:6px 0}.jgu input{width:auto;margin:0}.jgu textarea{width:100%}
      .jgu .jgp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:10px 0}
      .jgu .jgp-grid label{display:flex;flex-direction:column;gap:4px;font-size:13px;color:#445;font-weight:600}
      .jgu .jgp-grid input,.jgu .jgp-grid select{width:100%}
      .jgu .jgp-kids{display:flex;flex-wrap:wrap;gap:8px 14px;margin:8px 0}
      .jgu .jgp-kids label{display:inline-flex;align-items:center;gap:5px;font-size:14px;white-space:nowrap}
      .jgu .jgp-yen{width:7.5em;text-align:right;font-variant-numeric:tabular-nums}
      .jgu .jgp-act{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin-top:12px}
      .jgu .jgb-row{display:grid;grid-template-columns:minmax(140px,1fr) minmax(180px,1.2fr) 120px minmax(140px,1fr) auto;gap:8px;align-items:center;padding:10px 0;border-bottom:1px solid var(--line)}
      .jgu .jgb-row:last-child{border-bottom:0}
      .jgu .jgb-row.hi{outline:3px solid #e8833a;border-radius:6px;padding:10px 8px;background:#fff8ee}
      .jgu .jgb-row select,.jgu .jgb-row input{width:100%}
      @media(min-width:960px){.jgu{font-size:18px}.jgu table{font-size:16px}.jgu th{font-size:14px}.jgu .note{font-size:14px}.jgu small{font-size:13.5px}
        .jgu .jc h4{font-size:19px}.jgu button.j,.jgu button.jgo,.jgu button.jl,.jgu button.jr{font-size:15px;padding:8px 14px}.jgu input,.jgu select,.jgu textarea{font-size:16px}.jgu .tag{font-size:13px}}
      .jgu .show-sp{display:none}@media(max-width:700px){.jgu .hide-sp{display:none}.jgu .show-sp{display:block}.jgu th,.jgu td{font-size:13px}.jgu .jgb-row{grid-template-columns:1fr;gap:6px}}
    </style>`;
  }

  // ===== メールで届いた一覧表を入れる（代理入力）＋事業所番号を追加 =====
  function proxySection(m) {
    const offices = D.offices.filter(o => o.active && !o.is_test);
    const rows = offices.map(o => {
      const ocs = ocsForMonth(o.id);
      if (!ocs.length && S.proxy !== o.id) return '';
      const sub = latestSub(o.id);
      const filled = ocs.filter(oc => { const r = rowOf(sub, oc.id); return r && r.total_yen != null; }).length;
      let badge;
      if (sub && filled > 0) badge = sub.source === 'leo_proxy_mail' ? '<span class="tag t-ok">入力済み（代理入力）</span>' : '<span class="tag t-ok">届いた</span>';
      else badge = '<span class="tag t-no">まだ</span>';
      return `<tr>
        <td><b>${esc(o.name)}</b><br><small class="note">${esc(o.office_no || '番号なし')}</small><small class="note show-sp">${esc(o.service_kind || '')}／${ocs.map(c => esc(c.child)).join('、') || '—'}</small></td>
        <td class="hide-sp">${esc(o.service_kind || '')}</td>
        <td class="hide-sp">${ocs.map(c => esc(c.child)).join('、') || '—'}</td>
        <td>${badge}</td>
        <td style="text-align:right;white-space:nowrap"><button class="jl" onclick="jguOpenProxy(${o.id})">${sub && filled > 0 ? '直す' : '入れる'}</button></td>
      </tr>`;
    }).filter(Boolean).join('');

    let formHtml = '';
    if (S.proxy) {
      const o = officeOf(S.proxy);
      if (o) {
        const ocs = ocsForMonth(o.id);
        const sub = latestSub(o.id);
        const prevSub = latestSub(o.id, D.prev);
        const fRows = ocs.map(oc => {
          const ci = childInfo(oc);
          const cur = rowOf(sub, oc.id), prv = rowOf(prevSub, oc.id);
          const val = cur && cur.total_yen != null ? String(cur.total_yen) : '';
          // 同じ子の別サービス（この月に有効な別事業所）
          const others = D.ocs.filter(x => x.id !== oc.id && x.child === oc.child && ocActiveIn(x, S.ym))
            .map(x => officeOf(x.office_id)).filter(x => x && x.active && !x.is_test);
          const sameCorp = others.filter(x => x.name === o.name);
          const otherNote = (sameCorp.length ? sameCorp : others).map(x =>
            `<span class="tag t-b">${esc(x.service_kind)} ${esc(x.office_no || '')} は別の行で入れます</span>`
          ).join(' ') || '<small class="note">なし</small>';
          return `<tr>
            <td><b>${esc(oc.child)}</b></td>
            <td>${last4(ci.jno)}</td>
            <td class="n">${prv && prv.total_yen != null ? JGU.yen(prv.total_yen) + '円' : '—'}</td>
            <td><input class="jgp-yen" id="jgp_y_${oc.id}" inputmode="numeric" autocomplete="off" value="${esc(val)}" placeholder="例 12000"> 円<br><small class="note">一覧表に載っていなければ空のまま</small></td>
            <td class="hide-sp">${otherNote}</td>
          </tr>`;
        }).join('');
        formHtml = `<div class="jc" id="jgu_proxy_box">
          <h4>${esc(o.name)}（${esc(o.office_no || '番号なし')}・${esc(o.service_kind || '')}） ${m}月分</h4>
          ${ocs.length ? `<div class="scroll"><table><tr><th>児童</th><th>受給者証</th><th class="n">前の月</th><th>届いた一覧表の総費用額</th><th class="hide-sp">同じ子の別サービス</th></tr>${fRows}</table></div>
          <p style="margin-top:10px">メモ <input id="jgp_note" maxlength="300" style="width:min(360px,100%)" value="${esc((sub && sub.received_note) || '')}" placeholder="例：12/28 メールで受領"></p>
          <div class="jgp-act"><button class="jgo" onclick="jguSaveProxy(${o.id})">保存する</button><button class="jl" onclick="jguCloseProxy()">やめる</button><small class="note">前に入れた分は消えず、新しい版として残ります。</small></div>`
          : '<p class="note">この月にこの事業所の対象になっている児童がいません。</p><p><button class="jl" onclick="jguCloseProxy()">閉じる</button></p>'}
        </div>`;
      }
    }

    const addBox = S.addingOffice ? `<div class="gd" id="jgu_add_office_box">
      <b>＋ 事業所番号を追加</b>
      <div class="jgp-grid">
        <label>事業所名<input id="jga_name" maxlength="200" placeholder="例：ひだまり学園"></label>
        <label>事業所番号（10桁）<input id="jga_no" inputmode="numeric" maxlength="10" placeholder="例 2450200199"></label>
        <label>サービス種類<select id="jga_kind">${JGU.KINDS.map(k => `<option>${esc(k)}</option>`).join('')}</select></label>
        <label>開始月<input id="jga_from" value="${esc(S.ym)}" placeholder="YYYY-MM"></label>
      </div>
      <p style="margin:6px 0 4px;font-size:13px;font-weight:600;color:#445">この事業所を使う児童：</p>
      <div class="jgp-kids">${D.kids.map((k, idx) => `<label><input type="checkbox" class="jga_kid" id="jga_k_${idx}" value="${esc(k.name)}"> ${esc(k.name)}</label>`).join('')}</div>
      <p class="note">同じ番号がすでにあれば追加しません。同じ法人の別サービスは、名前が同じでも番号が違えば追加できます。</p>
      <div class="jgp-act"><button class="jgo" onclick="jguAddOfficeSubmit()">追加して、この月の金額を入れる</button><button class="jl" onclick="jguToggleAddOffice(false)">やめる</button></div>
    </div>` : '';

    return `<div class="jc" id="jgu_proxy_sec">
      <h4>メールで届いた一覧表を入れる（代理入力）</h4>
      <p class="note">メールで一覧表を送ってくる事業所の分を、ここで入れます。同じ法人でも、事業所番号が違えば別の行になります。リンクは送りません。</p>
      <div class="scroll"><table><tr><th>事業所</th><th class="hide-sp">サービス</th><th class="hide-sp">対象の児童</th><th>${m}月分</th><th></th></tr>${rows || '<tr><td colspan="5">事業所がありません。</td></tr>'}</table></div>
      <div class="jgp-act"><button class="jl" onclick="jguToggleAddOffice(true)">＋ 事業所番号を追加</button><small class="note">届いた一覧表の事業所番号がまだ無いときに使います。</small></div>
      ${addBox}
    </div>${formHtml}`;
  }

  // ===== 他社が管理する子の結果票を入れる（B） =====
  function kanriBSection(m) {
    const left = new Set((D.infos || []).filter(i => i.left_on).map(i => i.name));
    const list = (D.kanriB || []).filter(k => !left.has(k.child));
    if (!list.length) return '';
    const kmBy = {}; (D.kmonths || []).forEach(x => { kmBy[x.child] = x; });
    const rows = list.map((k, i) => {
      const km = kmBy[k.child] || {};
      const done = km.result_kind != null && km.leo_burden != null;
      const hi = S.receive && S.receive === k.child ? ' hi' : '';
      return `<div class="jgb-row${hi}" id="jgu_rec_${i}" data-child="${esc(k.child)}">
        <div><b>${esc(k.child)}</b><br><small class="note">${esc(k.kanri_office_name || '他事業所')}${k.kanri_office_no ? '（' + esc(k.kanri_office_no) + '）' : ''}</small><br>${done ? `<span class="tag t-ok">受領済み（管理結果【${km.result_kind}】）</span>` : '<span class="tag t-w">結果票がまだ</span>'}</div>
        <div><small class="note">管理結果</small><select id="jgb_k_${i}">
          <option value="">選ぶ</option>
          <option value="1"${Number(km.result_kind) === 1 ? ' selected' : ''}>1：管理事業所で上限到達</option>
          <option value="2"${Number(km.result_kind) === 2 ? ' selected' : ''}>2：上限額以内で調整なし</option>
          <option value="3"${Number(km.result_kind) === 3 ? ' selected' : ''}>3：上限額を超え調整あり</option>
        </select></div>
        <div><small class="note">レオの負担額（円）</small><input id="jgb_b_${i}" inputmode="numeric" autocomplete="off" value="${km.leo_burden != null ? esc(String(km.leo_burden)) : ''}" placeholder="例 1273"></div>
        <div><small class="note">メモ（任意）</small><input id="jgb_n_${i}" maxlength="200" value="${esc(km.note || '')}" placeholder="例：${m}月分 結果票受領"></div>
        <div><button class="jgo" onclick="jguSaveReceive(${i})">保存する</button></div>
      </div>`;
    }).join('');
    return `<div class="jc" id="jgu_kanri_b_box">
      <h4>他社が管理する子の結果票を入れる（${m}月分）</h4>
      <p class="note">他の事業所から届いた「上限額管理結果票」の「管理結果（1〜3）」と「レオの負担額」を入れます。保存すると実費画面の反映で使えます。</p>
      ${rows}
    </div>`;
  }

  LEO_VIEWS.jogan_uke = async function () {
    { const q = new URLSearchParams((location.hash.split('?')[1]) || '');
      if (/^\d{4}-\d{2}$/.test(q.get('ym') || '')) S.ym = q.get('ym');
      if (q.has('child')) S.focus = q.get('child') || '';
      if (q.has('proxy')) S.proxy = +(q.get('proxy') || 0) || 0;
      if (q.has('receive')) S.receive = q.get('receive') || '';
      if (location.hash.includes('?')) try { history.replaceState(null, '', location.pathname + location.search + '#leo/jogan_uke'); } catch (e) {} }
    if (!S.ym) S.ym = defYm();
    try { await load(); } catch (e) { return `<p>この画面は会長・事務・レオの管理者・請求担当だけです。（${esc(e.message)}）</p>`; }
    const [y, m] = S.ym.split('-').map(Number);
    const offices = D.offices.filter(o => o.active);
    const ocsOf = o => ocsForMonth(o.id);
    // 集まり具合
    const statusRows = offices.flatMap(o => ocsOf(o).map(oc => {
      const s = rowState(oc);
      return `<tr><td>${esc(o.name)}${o.is_test ? ' <span class="test">見本</span>' : ''}<br><small class="note">${esc(o.service_kind || '')}</small></td><td>${last4(s.ci.jno)}<br><small>${esc(oc.child)}</small></td>
        <td>${s.sub && s.total != null ? fmtAt(s.sub.submitted_at) + (s.sub.version > 1 ? `<br><small>第${s.sub.version}版</small>` : '') + (s.sub.source === 'leo_proxy_mail' ? '<br><span class="tag t-w">代理入力（メール受領）</span>' : '') : '—'}${s.sub && s.sub.remarks ? `<br><small style="color:#b23a2a">備考：${esc(s.sub.remarks)}</small>` : ''}</td>
        <td class="n">${s.total != null ? JGU.yen(s.total) : '—'}</td><td class="n">${s.ichi != null ? JGU.yen(s.ichi) + (s.ci.mushouka ? '<br><small>無償化</small>' : '') : '—'}</td>
        <td><span class="tag ${s.st[1]}">${esc(s.st[0])}</span>${s.f ? `<br><small>${esc(s.f.note || '')}</small><br><button class="jr" onclick="jguResolve(${s.f.id})">確かめた</button>` : ''}</td></tr>`;
    })).join('');
    // リンク
    const linkRows = offices.map(o => {
      const l = activeLink(o.id), [ls, lc] = linkState(l), n = ocsOf(o).length;
      return `<tr><td><b>${esc(o.name)}</b>${o.is_test ? ' <span class="test">見本</span>' : ''}<br><small>${esc(o.office_no || '事業所番号なし')}・${esc(o.service_kind || '')}・${n}人<br>開くときの確認：${o.tel ? '電話の下4桁' : '事業所番号'}</small></td>
        <td class="hide-sp"><small>${esc(o.contact_email || 'メール未登録')}</small></td>
        <td><span class="tag ${lc}">${ls}</span>${l ? `<br><small>締切 ${JGU.md(l.deadline)}<br>期限 ${JGU.md(JGU.lastDay(l.expires_at))}<br>${l.opened_at ? '開いた ' + fmtAt(l.opened_at) : 'まだ開かれていない'}</small>` : ''}</td>
        <td style="white-space:nowrap">${o.office_no && n ? `<button class="jl" onclick="jguIssue(${o.id})">${l ? '作り直す' : '発行'}</button>` : '<small class="note">番号と児童を登録すると発行できます</small>'}
          ${n ? `<br><button class="jl" onclick="jguOpenProxy(${o.id})">代理入力（メール分）</button>` : ''}
          ${l ? `<br><button class="jl" onclick="jguGuide(${o.id})">案内文</button><br><button class="jr" onclick="jguRevoke(${l.id})">無効にする</button>` : ''}</td></tr>`;
    }).join('');
    const ST = window.LEO_JG_STEPS;
    if (S.focus || S.proxy || S.receive) setTimeout(() => {
      if (S.proxy) { const el = $('jgu_proxy_box'); if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
      else if (S.receive) { const el = document.querySelector(`#jgu_kanri_b_box .jgb-row[data-child="${CSS.escape(S.receive)}"]`) || $('jgu_kanri_b_box'); if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); S.receive = ''; }
      else if (S.focus) { const i = resultGroups().findIndex(g => !g.test && g.child === S.focus), el = document.getElementById('jgu_g_' + i); if (el) { el.style.outline = '3px solid #e8833a'; el.scrollIntoView({ block: 'center' }); } S.focus = ''; }
    }, 50);
    return `${ST ? `<div class="jst">${ST.css()}${ST.headHtml(S.ym, 'uke', 'jguShift')}</div>` : '<h3>上限管理</h3>'}<div class="jgu sheet-scroll">${css()}
      ${S.msg ? `<div class="jc" style="background:#dcefe4">${S.msg}</div>` : ''}
      ${proxySection(m)}
      ${kanriBSection(m)}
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

  // 代理入力フォームの開閉・保存（画面内フォーム。prompt は使わない）
  window.jguOpenProxy = function (id) { S.proxy = +id || 0; S.addingOffice = false; S.msg = ''; renderLeoView('jogan_uke'); };
  window.jguProxy = window.jguOpenProxy;
  window.jguCloseProxy = function () { S.proxy = 0; renderLeoView('jogan_uke'); };
  window.jguSaveProxy = async function (id) {
    const o = officeOf(id), ocs = ocsForMonth(id), rows = [];
    for (const oc of ocs) {
      const el = $('jgp_y_' + oc.id);
      const raw = el ? el.value : '';
      const t = JGU.parseYen(raw);
      if (String(raw).trim() !== '' && (t == null || Number.isNaN(t))) return alert(`${oc.child}：金額の形が違います（${raw}）`);
      if (String(raw).trim() !== '') rows.push({ oc_id: oc.id, total_yen: t });
    }
    if (!rows.length) return alert('金額が1つも入っていません。');
    const note = ($('jgp_note') && $('jgp_note').value.trim()) || '';
    if (DEMO) {
      const v = D.subs.filter(s => s.ym === S.ym && s.office_id === id).length + 1;
      D.subs.push({ id: Date.now(), ym: S.ym, office_id: id, version: v, service_kind: o.service_kind, contact: 'レオが代理入力（メール受領）', source: 'leo_proxy_mail', received_note: note, submitted_at: new Date().toISOString(), leo_jg_sub_row: rows.map(r => ({ oc_id: r.oc_id, child: (ocs.find(c => c.id === r.oc_id) || {}).child || '', total_yen: r.total_yen })) });
      S.proxy = 0; S.msg = `${esc(o.name)}（${esc(o.service_kind)}）：代理入力を第${v}版として保存しました（見本）。`; renderLeoView('jogan_uke'); return;
    }
    try {
      const v = await rpcSb('leo_jg_proxy_submit', { p_ym: S.ym, p_office_id: id, p_service_kind: o.service_kind, p_rows: rows, p_note: note });
      S.proxy = 0;
      S.msg = `${esc(o.name)}（${esc(o.service_kind)}）：代理入力を第${v}版として保存しました。`;
      renderLeoView('jogan_uke');
    } catch (e) { alert('保存できませんでした：' + e.message); }
  };

  window.jguToggleAddOffice = function (on) { S.addingOffice = !!on; if (on) S.proxy = 0; renderLeoView('jogan_uke'); };
  window.jguAddOfficeSubmit = async function () {
    const name = ($('jga_name') && $('jga_name').value.trim()) || '';
    const no = ($('jga_no') && $('jga_no').value.trim().replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))) || '';
    const kind = ($('jga_kind') && $('jga_kind').value) || '放課後等デイサービス';
    const fromYm = ($('jga_from') && $('jga_from').value.trim()) || S.ym;
    if (!name) return alert('事業所名を入れてください。');
    if (!/^\d{10}$/.test(no)) return alert('事業所番号は10桁の数字で入れてください。');
    if (fromYm && !/^\d{4}-(0[1-9]|1[0-2])$/.test(fromYm)) return alert('開始月は 2026-12 の形で入れてください。');
    if (D.offices.some(o => !o.is_test && o.office_no === no)) return alert(`事業所番号 ${no} はすでに登録されています。同じ番号は追加できません。`);
    const kids = [...document.querySelectorAll('.jga_kid:checked')].map(el => el.value);
    if (!kids.length) return alert('この事業所を使う児童を1人以上選んでください。');
    if (DEMO) {
      const nid = Math.max(100, ...D.offices.map(o => o.id)) + 1;
      D.offices.push({ id: nid, office_no: no, name, service_kind: kind, active: true, is_test: false, sort_no: D.offices.length + 1 });
      kids.forEach((k, i) => D.ocs.push({ id: Date.now() + i, office_id: nid, child: k, active: true, sort_no: i + 1, from_ym: fromYm || null, to_ym: null }));
      S.addingOffice = false; S.proxy = nid; S.msg = `${esc(name)}（${esc(no)}・${esc(kind)}）を追加しました（見本）。続けて金額を入れてください。`; renderLeoView('jogan_uke'); return;
    }
    try {
      const r = await sb('leo_jg_office', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ name, office_no: no, service_kind: kind, active: true, sort_no: D.offices.length + 1 }) });
      const oid = r && r[0] && r[0].id;
      if (!oid) throw new Error('事業所を追加できませんでした');
      await sb('leo_jg_office_child', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(kids.map((k, i) => ({ office_id: oid, child: k, active: true, sort_no: i + 1, from_ym: fromYm || null }))) });
      S.addingOffice = false; S.proxy = oid;
      S.msg = `${esc(name)}（${esc(no)}・${esc(kind)}）を追加しました。続けてこの月の金額を入れてください。`;
      renderLeoView('jogan_uke');
    } catch (e) { alert('追加できませんでした：' + e.message); }
  };

  // 他社管理の結果票保存（leo_jgs_receive）
  window.jguSaveReceive = async function (i) {
    const left = new Set((D.infos || []).filter(x => x.left_on).map(x => x.name));
    const list = (D.kanriB || []).filter(k => !left.has(k.child));
    const k = list[i]; if (!k) return;
    const rk = Number($('jgb_k_' + i).value || 0);
    const lbRaw = $('jgb_b_' + i).value;
    const lb = JGU.parseYen(lbRaw);
    const note = ($('jgb_n_' + i) && $('jgb_n_' + i).value.trim()) || '';
    if (![1, 2, 3].includes(rk)) return alert('管理結果（1・2・3）を選んでください。');
    if (lb == null || Number.isNaN(lb) || lb < 0) return alert('レオの負担額を数字で入れてください（0円は 0）。');
    if (DEMO) {
      const ex = D.kmonths.find(x => x.child === k.child);
      if (ex) Object.assign(ex, { result_kind: rk, leo_burden: lb, note });
      else D.kmonths.push({ ym: S.ym, child: k.child, result_kind: rk, leo_burden: lb, note });
      S.msg = `${esc(k.child)}：結果票（管理結果【${rk}】・レオ負担額 ${JGU.yen(lb)}円）を保存しました（見本）。`; renderLeoView('jogan_uke'); return;
    }
    try {
      await rpcSb('leo_jgs_receive', { p_ym: S.ym, p_child: k.child, p_result_kind: rk, p_leo_burden: lb, p_note: note });
      S.msg = `${esc(k.child)}：結果票（管理結果【${rk}】・レオ負担額 ${JGU.yen(lb)}円）を保存しました。`;
      renderLeoView('jogan_uke');
    } catch (e) { alert('保存できませんでした：' + e.message); }
  };

  // ===== 版の比較（先方の入力） =====
  function versionPicker() {
    const offs = D.offices.filter(o => D.subs.some(s => s.office_id === o.id && s.ym === S.ym));
    if (!offs.length) return '';
    return `<p style="margin-top:10px"><b>送られてきた版を見る・比べる：</b><select id="jgu_vo" onchange="jguShowVers()"><option value="">事業所を選ぶ</option>${offs.map(o => `<option value="${o.id}">${esc(o.name)}（${esc(o.service_kind)}・${D.subs.filter(s => s.office_id === o.id && s.ym === S.ym).length}版）</option>`).join('')}</select></p><div id="jgu_vbox"></div>`;
  }
  window.jguShowVers = function () {
    const id = +$('jgu_vo').value, box = $('jgu_vbox'); if (!id) { box.innerHTML = ''; return; }
    const subs = D.subs.filter(s => s.office_id === id && s.ym === S.ym), ocs = ocsForMonth(id);
    const head = subs.map(s => `<th class="n">第${s.version}版<br><small>${fmtAt(s.submitted_at)}</small></th>`).join('');
    const body = ocs.map(oc => `<tr><td>${last4(childInfo(oc).jno)}</td>${subs.map((s, i) => { const r = rowOf(s, oc.id), p = i ? rowOf(subs[i - 1], oc.id) : null, v = r ? r.total_yen : null, pv = p ? p.total_yen : null;
      return `<td class="n ${i && v !== pv ? 'chg' : ''}">${JGU.yen(v)}${r && r.num_wrong ? '<br><small>利用者ではない</small>' : ''}</td>`; }).join('')}</tr>`).join('');
    const meta = (k, lab) => `<tr><td>${lab}</td>${subs.map((s, i) => `<td class="n ${i && s[k] !== subs[i - 1][k] ? 'chg' : ''}"><small>${esc(s[k])}</small></td>`).join('')}</tr>`;
    box.innerHTML = `<div class="scroll"><table><tr><th>受給者証</th>${head}</tr>${body}${meta('service_kind', 'サービス種類')}${meta('contact', '連絡先')}${meta('remarks', '備考')}</table></div><p class="note">黄色が前の版から変わった所です。どの版も消さずに残っています。</p>`;
  };

  // ===== 管理結果 =====
  function resultGroups() {
    const g = {};
    D.ocs.filter(c => ocActiveIn(c, S.ym)).forEach(oc => {
      const o = officeOf(oc.office_id); if (!o || !o.active) return;
      const k = (o.is_test ? 't|' : 'r|') + oc.child;
      (g[k] = g[k] || { child: oc.child, test: o.is_test, items: [] }).items.push(oc);
    });
    return Object.values(g);
  }
  function groupCalc(gr) {
    const ci = childInfo(gr.items[0]), others = [], problems = [], missing = [];
    const m = +String(S.ym || '').slice(5);
    gr.items.forEach(oc => {
      const s = rowState(oc);
      if (s.f) {
        problems.push(`${s.o.name}：「利用者ではない」連絡の確認待ち`);
        missing.push({ child: gr.child, tag: '確認待ち', cls: 't-no', reason: `${s.o.name}（${s.o.service_kind} ${s.o.office_no || ''}）から「利用者ではない」連絡の確認待ちです`, act: { type: 'uke', child: gr.child, label: '受付所を開く ›' } });
      } else if (s.total == null) {
        problems.push(`${s.o.name}：未提出`);
        missing.push({ child: gr.child, tag: '一覧表がまだ', cls: 't-no', reason: `${s.o.name}（${s.o.service_kind} ${s.o.office_no || ''}）の${m}月分の総費用額がまだ入っていません`, act: { type: 'proxy', officeId: s.o.id, label: '代理入力を開く ›' } });
      } else {
        others.push({ office_id: s.o.id, office_no: s.o.office_no, name: s.o.name, total: s.total });
      }
    });
    if (ci.cap == null || ci.cap === '') {
      problems.push('上限月額が台帳（利用者情報）にありません');
      missing.push({ child: gr.child, tag: '台帳に欠け', cls: 't-w', reason: '上限月額が台帳（利用者情報）にありません', act: null });
    }
    if (!ci.jno) {
      problems.push('受給者証番号が台帳にありません');
      missing.push({ child: gr.child, tag: '台帳に欠け', cls: 't-w', reason: '受給者証番号が台帳にありません', act: null });
    }
    return { ci, others, problems, missing };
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
    if (DEMO) {
      const ver = D.results.filter(r => r.child === gr.child && r.is_test === gr.test).length + 1;
      D.results.push({ id: Date.now(), ym: S.ym, child: gr.child, version: ver, result_kind: c.kind, cap: c.cap, leo_total: v, lines: c.lines, sheet, is_test: gr.test, created_at: new Date().toISOString() });
      S.msg = `${esc(gr.child)}の結果票（第${ver}版）を作りました（見本）。`; renderLeoView('jogan_uke'); return;
    }
    try {
      const ver = await rpcSb('leo_jg_save_result', { p_ym: S.ym, p_child: gr.child, p_kind: c.kind, p_cap: c.cap, p_leo_total: v, p_leo_source: source, p_lines: c.lines, p_sheet: sheet, p_is_test: gr.test });
      S.msg = `${esc(gr.child)}の結果票（第${ver}版）を作りました。「第${ver}版」を押すと結果票が開きます（印刷→PDFに保存）。`;
      renderLeoView('jogan_uke');
    } catch (e) { alert(e.message); }
  };
  // 実費画面「上限額管理結果を反映」から使う（leo_jippi.js）。その月のレオが管理する子のうち、他の事業所の金額がそろった子の結果票を、
  // 「確定して結果票を作る」と同じ計算・同じ保存（leo_jg_save_result）で作る。最新の版と同じ内容なら作らない。見本（テスト事業所）は対象外。
  // 戻り値：{ made:[{child,version,kind}], same:[child], skip:[{child,reason}], missing:[{child,tag,cls,reason,act}] }。
  window.jguAutoResults = async function (ym) {
    const keep = S.ym, out = { made: [], same: [], skip: [], missing: [] };
    const sameLines = (a, b) => Array.isArray(a) && a.length === b.length && b.every((l, i) => String(a[i].office_id) === String(l.office_id) && Number(a[i].total) === Number(l.total) && Number(a[i].after) === Number(l.after));
    S.ym = ym;
    try {
      await load();
      for (const gr of resultGroups()) {
        if (gr.test) continue;
        const { ci, others, problems, missing } = groupCalc(gr), key = 'r|' + gr.child, ask = S.leoAsk[key] || [];
        if (ask.length === 1 && ask[0] === 'この月のレオの日誌・実績がありません') continue;   // この月にレオを使っていない
        ask.forEach(a => {
          problems.push('レオの金額 要確認（' + a + '）');
          missing.push({ child: gr.child, tag: '記録に欠け', cls: 't-w', reason: 'レオの日誌・実績に欠けがあります（' + a + '）', act: { type: 'uke', child: gr.child, label: '受付所を開く ›' } });
        });
        const v = S.leoAuto[key] != null ? Number(S.leoAuto[key]) : null;
        if ((v == null || Number.isNaN(v)) && !problems.length) {
          problems.push('レオの総費用額が出せません');
          missing.push({ child: gr.child, tag: '記録に欠け', cls: 't-w', reason: 'レオの総費用額が出せません', act: { type: 'uke', child: gr.child, label: '受付所を開く ›' } });
        }
        if (confOf(gr.child).st === 'diff') {
          problems.push('保護者確認が「相違あり」（直し待ち）');
          missing.push({ child: gr.child, tag: '相違あり', cls: 't-no', reason: '保護者確認が「相違あり」（直し待ち）です', act: { type: 'uke', child: gr.child, label: '受付所を開く ›' } });
        }
        if (problems.length) {
          out.skip.push({ child: gr.child, reason: problems.join('／') });
          missing.forEach(x => out.missing.push(x));
          continue;
        }
        const c = JGU.calc({ cap: ci.cap, mushouka: ci.mushouka, leo: { total: v }, others });
        const last = latestResult(gr.child, false);
        if (last && !last.provisional && Number(last.result_kind) === Number(c.kind) && sameLines(last.lines, c.lines)) { out.same.push(gr.child); continue; }
        const sheet = { ym, city_no: ci.city, jukyusha_no: ci.jno, guardian: ci.guardian, child: gr.child, cap: c.cap, kind: c.kind,
          lines: c.lines, sumTotal: c.sumTotal, sumBurden: c.sumBurden, sumAfter: c.sumAfter, made_on: today() };
        if (DEMO) {
          out.made.push({ child: gr.child, version: 1, kind: c.kind });
          continue;
        }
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
  window.jguShift = d => { S.ym = ymAdd(S.ym, d); S.msg = ''; S.open = {}; S.proxy = 0; renderLeoView('jogan_uke'); };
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
    const fmtRange = c => (c.from_ym || c.to_ym) ? `（${c.from_ym || ''}〜${c.to_ym || ''}）` : '';
    const list = D.offices.map(o => {
      const cs = D.ocs.filter(c => c.office_id === o.id && c.active).map(c => esc(c.child) + esc(fmtRange(c)));
      return `<tr style="${o.active ? '' : 'opacity:.6'}"><td><b>${esc(o.name)}</b>${o.is_test ? ' <span class="test">見本</span>' : ''}<br><small>${esc(o.office_no || '番号未登録')}・${esc(o.service_kind)}<br>電話 ${esc(o.tel || '未登録')}</small></td>
        <td class="hide-sp"><small>${esc(o.contact_name || '')}<br>${esc(o.contact_email || 'メール未登録')}</small></td><td><small>${cs.join('、') || '—'}</small></td>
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
