// 法定代理受領通知（#dairi-juryo）
// 対象：レオ（児発・放デイ）・茶夢（生活介護）・金斗雲（居宅介護）
// 権限：閲覧・作成・送信記録＝会長・事務・請求担当（dairi_juryo_can()）、承認＝会長（is_chair()）のみ。
// 送信：レオ実費請求（#leo/jippi）と同じ「会長承認→文面コピー→公式LINEで手動送信→送信済みチェック」方式。ポータルから自動送信はしない。
// ※公開リポジトリのため、実在の利用者名・保護者名・受給者証番号・実金額は一切書かないこと。
(function () {
  'use strict';

  const DJ = {
    offices: [],
    office: 'leo',
    ym: '',
    batch: null,
    items: [],
    can: null,
    loading: false,
    busy: false,
    msg: '',
    msgErr: false,
    editId: null,
    previewId: null,
    printMode: null, // null | 'one' | 'all'
    demoStore: null,
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function isDemo() { return typeof DEMO !== 'undefined' && !!DEMO; }
  function isChair() { return typeof IS_CHAIR !== 'undefined' && !!IS_CHAIR; }

  function sessToken() {
    try { return (JSON.parse(localStorage.getItem('sess') || 'null') || {}).token || ''; }
    catch (e) { return ''; }
  }

  async function rpc(name, body) {
    const tok = sessToken();
    const r = await fetch(C.supabaseUrl + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { apikey: C.supabaseKey, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
    });
    const txt = await r.text();
    let j = null;
    try { j = txt ? JSON.parse(txt) : null; } catch (e) {}
    if (!r.ok) throw new Error((j && (j.message || j.error_description || j.hint)) || txt || ('HTTP ' + r.status));
    return j;
  }

  async function loadScriptOnce(src) {
    const key = src.split('?')[0];
    if (document.querySelector('script[data-dj-src="' + key + '"]')) return;
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src + (src.includes('?') ? '&' : '?') + 'v=' + (window.PORTAL_BUILD || '1');
      s.setAttribute('data-dj-src', key);
      s.onload = resolve;
      s.onerror = () => reject(new Error(src + ' を読み込めませんでした'));
      document.head.appendChild(s);
    });
  }

  async function dairiJuryoCan() {
    if (isDemo()) return true;
    if (DJ.can !== null) return DJ.can;
    try {
      const ok = await rpc('dairi_juryo_can', {});
      DJ.can = ok === true;
      return DJ.can;
    } catch (e) {
      DJ.can = false;
      return false;
    }
  }
  window.dairiJuryoCan = dairiJuryoCan;

  function curOffice() {
    return DJ.offices.find(o => o.office_key === DJ.office) || DJ.offices[0] || null;
  }

  function ensureDemoStore() {
    if (!DJ.demoStore) {
      const seed = DairiJuryoLib.demoSeed();
      DJ.demoStore = {
        offices: seed.offices,
        batches: { 'leo:2026-11': seed.batch },
        items: { 'leo:2026-11': seed.items },
        nextId: 100,
      };
    }
    return DJ.demoStore;
  }

  function injectStyle() {
    if (document.getElementById('dj_style')) return;
    const st = document.createElement('style');
    st.id = 'dj_style';
    st.textContent = `
      .dj{--g:#2e6b4f;--g2:#1f4e38;--ink:#232825;--sub:#5e6862;--line:#ddd8cb;--bg:#f8f6f0;--warn:#b26a00;--err:#b42318;color:var(--ink);font-size:15px;line-height:1.55;max-width:1040px;margin:0 auto}
      .dj-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
      .dj-top h3{margin:0;font-size:22px;color:var(--g2)}
      .dj-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 14px}
      #view .dj button.dj-tab{padding:8px 14px;border-radius:10px;border:1.5px solid var(--line);background:#fff;color:var(--ink);font-weight:700;cursor:pointer;width:auto;font-size:14px;margin:0}
      #view .dj button.dj-tab.on{background:var(--g);border-color:var(--g);color:#fff}
      .dj-bar{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:14px}
      .dj-bar label{display:inline-flex;align-items:center;gap:6px;font-weight:700;font-size:14px;margin:0}
      .dj-bar input[type="month"],.dj-bar input[type="date"]{width:auto;padding:7px 10px;font-size:15px;border:1px solid #c7c2b5;border-radius:8px;background:#fff}
      .dj-meta{font-size:13px;color:var(--sub);margin:4px 0 0}
      .dj-card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px 18px;margin:12px 0;box-shadow:0 1px 3px rgba(0,0,0,.04)}
      .dj-card h4{margin:0 0 8px;font-size:16px;color:var(--g2);display:flex;align-items:center;gap:8px}
      .dj-step{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:#e4efe9;color:var(--g);font-weight:800;font-size:13px;flex:none}
      .dj-acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
      #view .dj .dj-btn{padding:8px 13px;border-radius:9px;border:1.5px solid var(--g);background:var(--g);color:#fff;font-weight:700;font-size:13px;cursor:pointer;width:auto;display:inline-flex;align-items:center;gap:6px;text-decoration:none;margin:0}
      #view .dj .dj-btn.sec{background:#fff;color:var(--g)}
      #view .dj .dj-btn.warn{background:#fff7e6;border-color:#d48806;color:#874d00}
      #view .dj .dj-btn.danger{background:#fff;border-color:var(--err);color:var(--err)}
      .dj-btn:disabled,.dj-btn.dis{opacity:.45;cursor:not-allowed;pointer-events:none}
      .dj-drop{position:relative;display:inline-flex;align-items:center;gap:8px;padding:9px 14px;border:2px dashed var(--g);border-radius:9px;background:#f4faf6;color:var(--g2);font-weight:700;font-size:14px;cursor:pointer}
      .dj-drop input{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%;height:100%}
      .dj-msg{padding:10px 14px;border-radius:10px;margin:10px 0;font-size:14px;font-weight:600;background:#e8f5ee;border:1px solid #a8d5bc;color:#1b4d33}
      .dj-msg.err{background:#fdecea;border-color:#f3b5ae;color:#8a1c12}
      .dj-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:10px 0}
      .dj-kpi{background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:10px 12px}
      .dj-kpi small{display:block;font-size:12px;color:var(--sub)}
      .dj-kpi b{font-size:20px;color:var(--ink)}
      .dj-twrap{overflow-x:auto}
      #view .dj table.dj-t{width:100%;border-collapse:collapse;font-size:13px}
      #view .dj table.dj-t th{background:#eef3ef;color:#3d4c43;text-align:left;padding:7px 8px;border-bottom:2px solid var(--line);white-space:nowrap;font-size:12px}
      #view .dj table.dj-t th.r,#view .dj table.dj-t td.r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
      #view .dj table.dj-t td{padding:8px;border-bottom:1px solid #ece8dc;vertical-align:middle}
      #view .dj table.dj-t small{font-size:11.5px;display:inline-block}
      #view .dj .dj-act-row td{padding:4px 8px 10px;border-bottom:1px solid #dfd9c8;background:#fcfbf7}
      .dj-tag{display:inline-block;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:700;white-space:nowrap}
      .dj-tag.pdf{background:#e4f4eb;color:#1c5e3a}
      .dj-tag.man{background:#e8f0fe;color:#1d4ed8}
      .dj-tag.drf{background:#fff4d6;color:#8a5300}
      .dj-tag.err{background:#fdecea;color:#a61b1b}
      .dj-tag.line-ok{background:#e6f7ed;color:#186a3b}
      .dj-tag.line-no{background:#f2f0ea;color:#625c51}
      .dj-approve{border:2px solid #d4a017;background:#fffbf0;border-radius:14px;padding:14px 16px;margin:14px 0}
      .dj-approve.ok{border-color:var(--g);background:#eef8f2}
      .dj-sample-msg{background:#fff;border:1px solid var(--line);border-radius:10px;padding:10px 12px;font-size:13px;white-space:pre-wrap;max-height:220px;overflow:auto;margin:8px 0}
      .dj-cards{display:none}
      .dj-mcard{border:1px solid var(--line);border-radius:12px;padding:12px;margin:10px 0;background:#fff}
      .dj-mcard-h{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:6px}
      .dj-mcard-nums{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;background:var(--bg);border-radius:8px;padding:8px;margin:8px 0;font-size:13px}
      .dj-mcard-nums span small{display:block;color:var(--sub);font-size:11px}
      .dj-modal-bg{position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:999;display:flex;align-items:flex-start;justify-content:center;padding:18px 10px;overflow:auto}
      .dj-modal{background:#fff;border-radius:14px;max-width:820px;width:100%;padding:18px;box-shadow:0 12px 36px rgba(0,0,0,.25)}
      .dj-form-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
      .dj-form-grid label{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:700;color:#444}
      .dj-form-grid input,.dj-form-grid select{padding:8px 10px;border:1px solid #c7c2b5;border-radius:8px;font-size:15px}
      /* A4 通知書 */
      .dj-sheet{background:#fff;color:#111;border:1px solid #ccc;padding:22mm 18mm;font-family:'Hiragino Mincho ProN','Yu Mincho','Noto Serif JP',serif;line-height:1.8;font-size:11pt;box-sizing:border-box;width:100%;max-width:210mm;margin:0 auto}
      .dj-sheet-title{text-align:center;font-size:18pt;font-weight:700;letter-spacing:.18em;border-bottom:2px solid #111;padding-bottom:6px;margin:0 0 18px}
      .dj-sheet-top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:18px}
      .dj-sheet-to{font-size:13pt;font-weight:700;border-bottom:1px solid #333;padding-bottom:2px;min-width:180px}
      .dj-sheet-ym{text-align:right;font-size:11.5pt;font-weight:700}
      .dj-sheet-body{margin:0 0 18px;text-indent:1em}
      .dj-sheet-sec{margin:14px 0}
      .dj-sheet-sec h5{margin:0 0 6px;font-size:11.5pt;font-weight:700}
      .dj-sheet-target{font-size:12.5pt;font-weight:700;padding-left:16px}
      table.dj-sheet-tbl{width:100%;border-collapse:collapse;margin-top:6px;font-size:11pt}
      table.dj-sheet-tbl th,table.dj-sheet-tbl td{border:1px solid #444;padding:8px 12px}
      table.dj-sheet-tbl th{background:#f5f5f5;text-align:left;width:58%}
      table.dj-sheet-tbl td{text-align:right;font-weight:700;font-variant-numeric:tabular-nums}
      .dj-sheet-office{margin-top:24px;border-top:1px solid #888;padding-top:12px;font-size:10.5pt;line-height:1.7}
      .dj-sheet-note{margin-top:18px;padding:10px 12px;background:#f8f8f6;border:1px solid #bbb;font-size:9.5pt;line-height:1.6}
      .dj-print-wrap{display:none}
      @media (max-width:740px){
        .dj-twrap{display:none}
        .dj-cards{display:block}
        .dj-form-grid{grid-template-columns:1fr}
        .dj-sheet{padding:16px;font-size:13px}
        .dj-sheet-title{font-size:18px}
      }
      @media print{
        body > *:not(#dj_print_root){display:none !important}
        #dj_print_root{display:block !important}
        @page{size:A4 portrait;margin:12mm}
        .dj-sheet{border:none;padding:8mm 6mm;max-width:none;width:100%;page-break-after:always}
        .dj-sheet:last-child{page-break-after:auto}
      }
    `;
    document.head.appendChild(st);
  }

  function renderNoticeHtml(office, ym, item, issueDate) {
    const n = DairiJuryoLib.buildNoticeData(office, ym, item, issueDate);
    return `<article class="dj-sheet">
      <h2 class="dj-sheet-title">${esc(n.title)}</h2>
      <div class="dj-sheet-top">
        <div class="dj-sheet-to">${esc(n.recipientLine)}</div>
        <div class="dj-sheet-ym">${esc(n.ymLabel)}<br><span style="font-weight:400;font-size:10pt">発行日：${esc(n.issueDateLabel)}</span></div>
      </div>
      <p class="dj-sheet-body">${esc(n.body)}</p>
      <div class="dj-sheet-sec">
        <h5>1. ${esc(n.targetLabel)}</h5>
        <div class="dj-sheet-target">${esc(n.targetLine)}</div>
      </div>
      <div class="dj-sheet-sec">
        <h5>2. 受領金額内訳</h5>
        <table class="dj-sheet-tbl">
          <tr><th>総費用額（10割）</th><td>${esc(DairiJuryoLib.yen(n.totalYen))}</td></tr>
          <tr><th>法定代理受領額（給付費等）</th><td>${esc(DairiJuryoLib.yen(n.benefitYen))}</td></tr>
          <tr><th>利用者負担額（決定額）</th><td>${esc(DairiJuryoLib.yen(n.burdenYen))}</td></tr>
        </table>
      </div>
      <div class="dj-sheet-office">
        <div><b>【事業所情報】</b></div>
        <div>指定事業所：${esc(n.officeName)}（事業所番号：${esc(n.officeNo)}）</div>
        <div>所在地：${esc(n.address)}</div>
        <div>電話番号：${esc(n.phone)}</div>
        <div>管理者：${esc(n.managerName)}</div>
      </div>
      <div class="dj-sheet-note">${esc(n.note)}</div>
    </article>`;
  }

  async function loadOffices() {
    if (isDemo()) {
      DJ.offices = ensureDemoStore().offices;
      return;
    }
    DJ.offices = (await rpc('dairi_juryo_offices_get', {})) || [];
  }

  async function loadMonth() {
    DJ.loading = true;
    draw();
    try {
      if (!DJ.offices.length) await loadOffices();
      if (isDemo()) {
        const st = ensureDemoStore();
        const k = DJ.office + ':' + DJ.ym;
        DJ.batch = st.batches[k] || { office_key: DJ.office, ym: DJ.ym, payment_date: '', issue_date: '', source_kind: 'portal_draft', approved_at: null, approved_snapshot_hash: null };
        DJ.items = (st.items[k] || []).slice();
      } else {
        const [bs, its] = await Promise.all([
          sb(`dairi_juryo_batches?office_key=eq.${encodeURIComponent(DJ.office)}&ym=eq.${encodeURIComponent(DJ.ym)}&select=*`),
          sb(`dairi_juryo_items?office_key=eq.${encodeURIComponent(DJ.office)}&ym=eq.${encodeURIComponent(DJ.ym)}&select=*&order=id.asc`),
        ]);
        DJ.batch = (bs && bs[0]) || { office_key: DJ.office, ym: DJ.ym, payment_date: '', issue_date: '', source_kind: 'portal_draft', approved_at: null, approved_snapshot_hash: null };
        DJ.items = its || [];
      }
    } catch (e) {
      DJ.msg = '読み込みに失敗しました：' + (e.message || e);
      DJ.msgErr = true;
    } finally {
      DJ.loading = false;
      draw();
    }
  }

  async function saveBatchMeta(patch) {
    const next = Object.assign({
      office_key: DJ.office,
      ym: DJ.ym,
      payment_date: (DJ.batch && DJ.batch.payment_date) || null,
      issue_date: (DJ.batch && DJ.batch.issue_date) || null,
      source_kind: (DJ.batch && DJ.batch.source_kind) || 'portal_draft',
      source_file_name: (DJ.batch && DJ.batch.source_file_name) || null,
    }, patch || {});
    // メタ変更時は承認を自動解除（再承認を必須にする）
    next.approved_at = null;
    next.approved_by = null;
    next.approved_snapshot_hash = null;

    if (isDemo()) {
      const st = ensureDemoStore();
      st.batches[DJ.office + ':' + DJ.ym] = Object.assign({}, DJ.batch, next);
      DJ.batch = st.batches[DJ.office + ':' + DJ.ym];
      return;
    }
    const rows = await sb('dairi_juryo_batches?on_conflict=office_key,ym', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify([next]),
    });
    if (rows && rows[0]) DJ.batch = rows[0];
  }

  async function upsertItems(rows, sourceKind, fileName) {
    if (!rows.length) return;
    await saveBatchMeta({
      source_kind: sourceKind || (DJ.batch && DJ.batch.source_kind) || 'portal_draft',
      source_file_name: fileName !== undefined ? fileName : ((DJ.batch && DJ.batch.source_file_name) || null),
    });
    if (isDemo()) {
      const st = ensureDemoStore();
      const k = DJ.office + ':' + DJ.ym;
      const cur = (st.items[k] || []).slice();
      for (const r of rows) {
        const idx = cur.findIndex(x => x.user_key === r.user_key);
        if (idx >= 0) cur[idx] = Object.assign({}, cur[idx], r);
        else cur.push(Object.assign({ id: st.nextId++, sent: false, sent_at: null }, r));
      }
      st.items[k] = cur;
      DJ.items = cur.slice();
      return;
    }
    const payload = rows.map(r => ({
      office_key: DJ.office,
      ym: DJ.ym,
      user_key: String(r.user_key),
      target_name: String(r.target_name || ''),
      recipient_name: r.recipient_name || null,
      jukyusha_no: r.jukyusha_no || null,
      status: r.status || 'missing',
      status_reason: r.status_reason || null,
      total_yen: r.total_yen != null ? Math.trunc(r.total_yen) : null,
      benefit_yen: r.benefit_yen != null ? Math.trunc(r.benefit_yen) : null,
      burden_yen: r.burden_yen != null ? Math.trunc(r.burden_yen) : null,
      amount_source: r.amount_source || 'portal_draft',
      line_linked: !!r.line_linked,
      note: r.note || null,
    }));
    await sb('dairi_juryo_items?on_conflict=office_key,ym,user_key', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(payload),
    });
    const its = await sb(`dairi_juryo_items?office_key=eq.${encodeURIComponent(DJ.office)}&ym=eq.${encodeURIComponent(DJ.ym)}&select=*&order=id.asc`);
    DJ.items = its || [];
  }

  // ポータル請求データから試算を読み込む（推測で埋めない）
  async function djImportPortal() {
    if (DJ.busy) return;
    if (isDemo()) {
      DJ.msg = '見本モードではサンプルデータを表示しています。';
      DJ.msgErr = false;
      return draw();
    }
    DJ.busy = true; DJ.msg = 'ポータルの請求データを読み込んでいます…'; DJ.msgErr = false; draw();
    try {
      const ym = DJ.ym;
      const [y, m] = ym.split('-').map(Number);
      const last = new Date(y, m, 0).getDate();
      const a = ym + '-01', b = ym + '-' + String(last).padStart(2, '0');
      const rows = [];

      if (DJ.office === 'leo') {
        if (!window.leoJoganSend) await loadScriptOnce('leo_jogan_send.js');
        const [costs, jippi, kids, infos] = await Promise.all([
          window.leoJoganSend.leoCostsForMonth(ym, true),
          sb(`leo_jippi?ym=eq.${ym}&select=child,guardian,burden`),
          sb('leo_children?select=name,jukyusha_no,mushouka'),
          sb('leo_child_info?select=name,guardian_name'),
        ]);
        const jipMap = {}, kidMap = {}, infoMap = {};
        (jippi || []).forEach(r => { jipMap[r.child] = r; });
        (kids || []).forEach(k => { kidMap[k.name] = k; });
        (infos || []).forEach(i => { infoMap[i.name] = i; });
        const names = [...new Set([...Object.keys(costs || {}), ...Object.keys(jipMap)])].sort();
        for (const name of names) {
          const c = (costs || {})[name] || {};
          const j = jipMap[name] || {};
          const k = kidMap[name] || {};
          const info = infoMap[name] || {};
          const guardian = (info.guardian_name || j.guardian || '').trim();
          const total = Number.isInteger(c.cost) ? c.cost : null;
          const burden = Number.isInteger(j.burden) ? j.burden : (k.mushouka ? 0 : null);
          const hasAsk = (c.ask || []).length > 0;
          let status = 'ok', reason = '', benefit = null;
          if (hasAsk) {
            status = 'missing';
            reason = '日誌・実績に要確認の項目あり（確認後に確定してください）';
          } else if (total == null || burden == null || total < burden) {
            status = 'missing';
            reason = total == null ? '総費用額が計算できません（実績・日誌を確認）' : '利用者負担額が未確定です（#leo/jippi を確認）';
          } else {
            benefit = total - burden;
          }
          rows.push({
            user_key: name,
            target_name: name,
            recipient_name: guardian || null,
            jukyusha_no: k.jukyusha_no || null,
            status,
            status_reason: reason,
            total_yen: status === 'ok' ? total : total,
            benefit_yen: benefit,
            burden_yen: burden,
            amount_source: 'portal_draft',
            line_linked: true, // レオは公式LINEアカウントマネージャー（トーク名＝児童名）で手動送信
          });
        }
      } else if (DJ.office === 'chamu') {
        await Promise.all([
          loadScriptOnce('vendor/encoding.min.js'),
          loadScriptOnce('rydeen-billing-lib.js'),
        ]);
        const [setRows, users, recs] = await Promise.all([
          sb('chamu_billing_settings?id=eq.1&select=*'),
          sb('chamu_users?select=*&order=sort.asc,name.asc'),
          sb(`chamu_service_records?service_date=gte.${a}&service_date=lte.${b}&select=*&order=service_date`),
        ]);
        const usedIds = new Set((recs || []).map(r => r.user_id));
        for (const u of (users || []).filter(x => usedIds.has(x.id))) {
          let total = null, burden = null, benefit = null;
          try {
            const uRecs = (recs || []).filter(r => r.user_id === u.id);
            const inp = window.ChamuLib.buildBillingInput(y, m, { settings: (setRows && setRows[0]) || null, users: [u], records: uRecs });
            if (inp.agg.length && !inp.blocking.length && window.RydBilling) {
              const built = window.RydBilling.buildBillingFiles(y, m, { office: inp.office, users: inp.users, agg: inp.agg });
              const s = built && built.summary;
              if (s && Number.isInteger(s.totalCost) && Number.isInteger(s.totalBenefit) && Number.isInteger(s.totalBurden)) {
                total = s.totalCost;
                benefit = s.totalBenefit;
                burden = s.totalBurden;
              }
            }
          } catch (e) {}
          const ok = total != null && burden != null && benefit != null && (benefit + burden === total);
          rows.push({
            user_key: u.id,
            target_name: u.name,
            recipient_name: u.name,
            jukyusha_no: u.recipient_no || null,
            status: ok ? 'ok' : 'missing',
            status_reason: ok ? '' : '請求試算の計算に必要な項目が不足しています（国保連PDFまたは手入力で確定してください）',
            total_yen: total,
            benefit_yen: benefit,
            burden_yen: burden,
            amount_source: 'portal_draft',
            line_linked: false, // 茶夢はLINE未連携（紙で渡す）
          });
        }
      } else if (DJ.office === 'kintoun') {
        if (!window.KinBilling) await loadScriptOnce('kin_billing.js');
        const [offRows, users, lines, codes, supply, visits] = await Promise.all([
          sb('kin_office_setting?select=*&order=id.desc&limit=1'),
          sb('kin_user?select=*&order=name'),
          sb(`kin_jisseki_line?month=eq.${ym}&select=*`),
          sb('kin_service_code?select=*'),
          sb('kin_supply?select=*'),
          sb(`kin_visit?visit_date=gte.${a}&visit_date=lte.${b}&select=user_id`),
        ]);
        const userMap = {};
        (users || []).forEach(u => { userMap[u.id] = u; });
        const visitUserIds = [...new Set((visits || []).map(v => v.user_id))];
        const calcByUid = {};
        if ((lines || []).length && window.KinBilling && typeof window.KinBilling.build === 'function') {
          try {
            const res = window.KinBilling.build(ym, lines, users || [], codes || [], supply || [], (offRows && offRows[0]) || {});
            (res.users || res.rows || []).forEach(r => { if (r && r.user_id != null) calcByUid[r.user_id] = r; });
          } catch (e) {}
        }
        const targetIds = [...new Set([...visitUserIds, ...(lines || []).map(l => l.user_id)])];
        for (const uid of targetIds) {
          const u = userMap[uid];
          if (!u) continue;
          const r = calcByUid[uid] || null;
          const total = r && Number.isInteger(r.total_yen) ? r.total_yen : null;
          const burden = r && Number.isInteger(r.burden_yen) ? r.burden_yen : null;
          const benefit = (total != null && burden != null && total >= burden) ? (total - burden) : null;
          const ok = total != null && burden != null && benefit != null;
          rows.push({
            user_key: String(uid),
            target_name: u.name,
            recipient_name: u.name,
            jukyusha_no: u.jukyusha_no || null,
            status: ok ? 'ok' : 'missing',
            status_reason: ok ? '' : ((lines || []).length ? '請求額を計算できませんでした（国保連PDFまたは手入力）' : '実績集計未作成（#kintoun/jisseki で集計、または国保連PDFを取り込んでください）'),
            total_yen: total,
            benefit_yen: benefit,
            burden_yen: burden,
            amount_source: 'portal_draft',
            line_linked: !!(u.line_user_id && String(u.line_user_id).trim()),
          });
        }
      }

      if (!rows.length) {
        DJ.msg = ym + ' の利用記録が見つかりませんでした。国保連PDFを取り込むか、手入力で追加してください。';
        DJ.msgErr = true;
      } else {
        await upsertItems(rows, 'portal_draft', null);
        DJ.msg = rows.length + '人分をポータルの請求データ（試算）から読み込みました。国保連の確認リストPDFで照合してから発行してください。';
        DJ.msgErr = false;
      }
    } catch (e) {
      DJ.msg = 'ポータルデータの読み込みに失敗しました：' + (e.message || e);
      DJ.msgErr = true;
    } finally {
      DJ.busy = false;
      draw();
    }
  }
  window.djImportPortal = djImportPortal;

  async function djInflate(bytes) {
    const ds = new DecompressionStream('deflate');
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function djImportPdf(input) {
    const file = input && input.files && input.files[0];
    if (input && 'value' in input) input.value = '';
    if (!file) return;
    DJ.busy = true; DJ.msg = '国保連PDFをブラウザ内で読み取っています…'; DJ.msgErr = false; draw();
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) {
        throw new Error('PDFファイルではありません');
      }
      if (!window.Shogu || typeof window.Shogu.extractPdfText !== 'function') {
        await loadScriptOnce('shogu_logic.js');
      }
      const text = await window.Shogu.extractPdfText(bytes, djInflate);
      const off = curOffice(); const parsed = DairiJuryoLib.parseKokuhoPdfText(text, off && off.office_no);
      if (!parsed.rows.length) {
        DJ.msg = (parsed.warnings && parsed.warnings.join(' ')) || 'PDFから明細を読み取れませんでした。手入力で登録してください。';
        DJ.msgErr = true;
      } else {
        const rec = DairiJuryoLib.reconcilePdfRows(DJ.items, parsed.rows);
        const toSave = rec.items.slice();
        // PDFにしか無い受給者証番号は、推測で名前を入れず「要確認（受給者証番号）」として追加
        for (const u of rec.unmatchedPdf) {
          toSave.push({
            user_key: 'pdf-' + u.jukyusha_no,
            target_name: '（氏名未照合 ' + u.jukyusha_no + '）',
            recipient_name: null,
            jukyusha_no: u.jukyusha_no,
            status: u.status === 'henrei' || u.status === 'horyu' ? u.status : 'missing',
            status_reason: u.status_reason || 'ポータル台帳に一致する利用者がありません（氏名を確認してください）',
            total_yen: u.total_yen,
            benefit_yen: u.benefit_yen,
            burden_yen: u.burden_yen,
            amount_source: 'kokuho_pdf',
            line_linked: false,
          });
        }
        await upsertItems(toSave, 'kokuho_pdf', file.name);
        const notes = [`国保連PDF（${file.name}）から ${parsed.rows.length}件を読み取り、${rec.matched}件を照合しました。`];
        if (rec.unmatchedPdf.length) notes.push(`台帳未一致が ${rec.unmatchedPdf.length}件あります。`);
        if (parsed.warnings.length) notes.push(parsed.warnings.join(' '));
        DJ.msg = notes.join(' ');
        DJ.msgErr = false;
      }
    } catch (e) {
      DJ.msg = 'PDFの読み取りに失敗しました：' + (e.message || e);
      DJ.msgErr = true;
    } finally {
      DJ.busy = false;
      draw();
    }
  }
  window.djImportPdf = djImportPdf;

  async function djSaveDates() {
    const payEl = document.getElementById('dj_pay_date');
    const issEl = document.getElementById('dj_issue_date');
    const pay = payEl ? payEl.value : '';
    const iss = issEl ? issEl.value : '';
    if (iss) {
      const v = DairiJuryoLib.validateIssueDate(DJ.ym, iss, pay);
      if (!v.ok) {
        DJ.msg = v.reason;
        DJ.msgErr = true;
        return draw();
      }
    }
    DJ.busy = true; draw();
    try {
      await saveBatchMeta({ payment_date: pay || null, issue_date: iss || null });
      DJ.msg = '支払日・発行日を保存しました（変更により会長承認はリセットされます）。';
      DJ.msgErr = false;
    } catch (e) {
      DJ.msg = '保存できませんでした：' + (e.message || e);
      DJ.msgErr = true;
    } finally {
      DJ.busy = false;
      draw();
    }
  }
  window.djSaveDates = djSaveDates;

  async function djApprove(approve) {
    if (!isChair() && !isDemo()) return alert('会長のみ承認できます。');
    const iss = DJ.batch && DJ.batch.issue_date;
    const pay = DJ.batch && DJ.batch.payment_date;
    if (approve) {
      const v = DairiJuryoLib.validateIssueDate(DJ.ym, iss, pay);
      if (!v.ok) { DJ.msg = v.reason; DJ.msgErr = true; return draw(); }
      const okItems = DJ.items.filter(DairiJuryoLib.canIssueNotice);
      if (!okItems.length) { DJ.msg = '通知対象（金額確定済み）の人がいません。'; DJ.msgErr = true; return draw(); }
      const off = curOffice();
      const missingRec = okItems.filter(it => !DairiJuryoLib.recipientOf(off, it));
      if (missingRec.length) { DJ.msg = '宛名（保護者名）が空の人が ' + missingRec.length + '人います。先に入力してください。'; DJ.msgErr = true; return draw(); }
      if (!confirm(`${off.office_name} ${DairiJuryoLib.toReiwaYm(DJ.ym)}（通知対象 ${okItems.length}人）の一覧と文面を承認しますか？\n承認すると、文面コピー・印刷・送信済みチェックが使えるようになります。`)) return;
    }
    DJ.busy = true; draw();
    try {
      const hash = DairiJuryoLib.computeApprovalHash(DJ.batch, DJ.items);
      if (isDemo()) {
        DJ.batch.approved_at = approve ? new Date().toISOString() : null;
        DJ.batch.approved_snapshot_hash = approve ? hash : null;
      } else {
        const res = await rpc('dairi_juryo_approve', { p_office: DJ.office, p_ym: DJ.ym, p_approve: !!approve, p_hash: hash });
        if (res) DJ.batch = res;
      }
      DJ.msg = approve ? '会長承認を登録しました。公式LINEへの手動送信・印刷が進められます。' : '承認を取り消しました。';
      DJ.msgErr = false;
    } catch (e) {
      DJ.msg = '承認の更新に失敗しました：' + (e.message || e);
      DJ.msgErr = true;
    } finally {
      DJ.busy = false;
      draw();
    }
  }
  window.djApprove = djApprove;

  async function djCopyLine(id) {
    if (!DairiJuryoLib.isApprovalValid(DJ.batch, DJ.items)) {
      return alert('会長の承認前には文面をコピーできません。');
    }
    const it = DJ.items.find(x => String(x.id) === String(id));
    const off = curOffice();
    if (!it || !off) return;
    const text = DairiJuryoLib.buildLineText(off, DJ.ym, it, DJ.batch.issue_date);
    try {
      await navigator.clipboard.writeText(text);
      DJ.msg = it.target_name + ' さんのLINE文面をコピーしました。公式LINEの1対1トークに貼って送ってください（ポータルからは自動送信しません）。';
      DJ.msgErr = false;
    } catch (e) {
      DJ.msg = 'コピーできませんでした。通知書プレビューから文面を選んでコピーしてください。';
      DJ.msgErr = true;
    }
    draw();
  }
  window.djCopyLine = djCopyLine;

  async function djToggleSent(id, checked) {
    if (checked && !DairiJuryoLib.isApprovalValid(DJ.batch, DJ.items)) {
      alert('会長の承認前には送信済みにできません。');
      return draw();
    }
    try {
      if (isDemo()) {
        const it = DJ.items.find(x => String(x.id) === String(id));
        if (it) { it.sent = !!checked; it.sent_at = checked ? new Date().toISOString() : null; }
      } else {
        const upd = await rpc('dairi_juryo_mark_sent', { p_item_id: Number(id), p_sent: !!checked });
        const idx = DJ.items.findIndex(x => String(x.id) === String(id));
        if (idx >= 0 && upd) DJ.items[idx] = upd;
      }
      DJ.msg = checked ? '送信済みに記録しました。' : '送信済みを解除しました。';
      DJ.msgErr = false;
    } catch (e) {
      DJ.msg = '更新できませんでした：' + (e.message || e);
      DJ.msgErr = true;
    }
    draw();
  }
  window.djToggleSent = djToggleSent;

  function djOpenEdit(id) { DJ.editId = id; draw(); }
  window.djOpenEdit = djOpenEdit;
  function djCloseModal() { DJ.editId = null; DJ.previewId = null; draw(); }
  window.djCloseModal = djCloseModal;

  async function djSaveItem() {
    const isNew = DJ.editId === 'new';
    const cur = isNew ? {} : (DJ.items.find(x => String(x.id) === String(DJ.editId)) || {});
    const targetName = (document.getElementById('dje_target').value || '').trim();
    const recName = (document.getElementById('dje_rec').value || '').trim();
    const jukyu = (document.getElementById('dje_jukyu').value || '').trim();
    const status = document.getElementById('dje_status').value;
    const reason = (document.getElementById('dje_reason').value || '').trim();
    const total = DairiJuryoLib.parseYenInt(document.getElementById('dje_total').value);
    const benefit = DairiJuryoLib.parseYenInt(document.getElementById('dje_benefit').value);
    const burden = DairiJuryoLib.parseYenInt(document.getElementById('dje_burden').value);
    const lineLinked = document.getElementById('dje_line').checked;

    if (!targetName) return alert('対象者名を入力してください。');
    if (Number.isNaN(total) || Number.isNaN(benefit) || Number.isNaN(burden)) return alert('金額は整数の円で入力してください。');
    const candidate = {
      user_key: cur.user_key || ('manual-' + Date.now()),
      target_name: targetName,
      recipient_name: recName || null,
      jukyusha_no: jukyu || null,
      status,
      status_reason: reason || null,
      total_yen: total,
      benefit_yen: benefit,
      burden_yen: burden,
      amount_source: 'manual',
      line_linked: lineLinked,
    };
    if (status === 'ok') {
      const v = DairiJuryoLib.validateItemAmounts(candidate);
      if (!v.ok) return alert(v.reason);
    }
    DJ.busy = true; draw();
    try {
      await upsertItems([candidate], 'manual');
      DJ.editId = null;
      DJ.msg = targetName + ' さんを保存しました（変更により会長承認はリセットされます）。';
      DJ.msgErr = false;
    } catch (e) {
      DJ.msg = '保存に失敗しました：' + (e.message || e);
      DJ.msgErr = true;
    } finally {
      DJ.busy = false;
      draw();
    }
  }
  window.djSaveItem = djSaveItem;

  function djPreview(id) { DJ.previewId = id; draw(); }
  window.djPreview = djPreview;

  function djPrint(ids) {
    const off = curOffice();
    if (!off) return;
    const list = DJ.items.filter(it => ids.includes(String(it.id)) && DairiJuryoLib.canIssueNotice(it));
    if (!list.length) return alert('印刷できる通知対象がありません。');
    let root = document.getElementById('dj_print_root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'dj_print_root';
      root.className = 'dj-print-wrap';
      document.body.appendChild(root);
    }
    root.innerHTML = list.map(it => renderNoticeHtml(off, DJ.ym, it, (DJ.batch && DJ.batch.issue_date) || '')).join('');
    window.print();
  }
  window.djPrintOne = id => djPrint([String(id)]);
  window.djPrintAll = () => {
    if (!DairiJuryoLib.isApprovalValid(DJ.batch, DJ.items)) return alert('全員分の印刷・PDFは会長承認後に使えます。');
    djPrint(DJ.items.filter(DairiJuryoLib.canIssueNotice).map(x => String(x.id)));
  };

  async function djDownloadPdf(id) {
    const off = curOffice();
    const it = DJ.items.find(x => String(x.id) === String(id));
    if (!off || !it || !DairiJuryoLib.canIssueNotice(it)) return;
    try {
      if (!window.html2canvas) await loadScriptOnce('vendor/html2canvas.min.js');
      if (!(window.jspdf && window.jspdf.jsPDF)) await loadScriptOnce('vendor/jspdf.umd.min.js');
      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:fixed;left:-9999px;top:0;width:794px;background:#fff;';
      wrap.innerHTML = renderNoticeHtml(off, DJ.ym, it, (DJ.batch && DJ.batch.issue_date) || '');
      document.body.appendChild(wrap);
      const canvas = await window.html2canvas(wrap.firstElementChild, { scale: 2, backgroundColor: '#ffffff' });
      document.body.removeChild(wrap);
      const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
      const w = 210, h = (canvas.height * w) / canvas.width;
      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, w, Math.min(297, h));
      pdf.save(`法定代理受領通知書_${off.office_name}_${DJ.ym}_${it.target_name}.pdf`);
    } catch (e) {
      alert('PDF保存に失敗しました（「印刷／PDF保存」から保存できます）：' + (e.message || e));
    }
  }
  window.djDownloadPdf = djDownloadPdf;

  function srcTag(src) {
    if (src === 'kokuho_pdf') return '<span class="dj-tag pdf">国保連PDF</span>';
    if (src === 'manual') return '<span class="dj-tag man">手入力</span>';
    return '<span class="dj-tag drf">試算（未照合）</span>';
  }

  function lineTag(off, it) {
    if (off && off.office_key === 'leo') return '<span class="dj-tag line-ok">公式LINE（手動）</span>';
    return it.line_linked
      ? '<span class="dj-tag line-ok">LINE連携済み</span>'
      : '<span class="dj-tag line-no">LINE未連携（紙で渡す）</span>';
  }

  function draw() {
    injectStyle();
    const view = document.getElementById('view');
    if (!view) return;
    const off = curOffice();
    const approved = DairiJuryoLib.isApprovalValid(DJ.batch, DJ.items);
    const okItems = DJ.items.filter(DairiJuryoLib.canIssueNotice);
    const exclItems = DJ.items.filter(it => it.status === 'henrei' || it.status === 'horyu');
    const missItems = DJ.items.filter(it => !DairiJuryoLib.canIssueNotice(it) && it.status !== 'henrei' && it.status !== 'horyu');
    const sentCnt = okItems.filter(it => it.sent).length;
    const lineNoCnt = okItems.filter(it => !(off && off.office_key === 'leo') && !it.line_linked).length;
    const dateCheck = DairiJuryoLib.validateIssueDate(DJ.ym, DJ.batch && DJ.batch.issue_date, DJ.batch && DJ.batch.payment_date);
    const minD = DairiJuryoLib.minIssueDate(DJ.ym);

    const tabsHtml = DJ.offices.map(o =>
      `<button type="button" class="dj-tab ${o.office_key === DJ.office ? 'on' : ''}" onclick="djPickOffice('${o.office_key}')">${esc(o.office_name)}（${esc(o.service_label)}）</button>`
    ).join('');

    const offMeta = off
      ? `<div class="dj-meta">事業所番号：<b>${esc(off.office_no || '未設定')}</b> ／ 根拠法：${esc(off.law_name)} ／ 給付費：${esc(off.benefit_name)} ／ 管理者：${esc(off.manager_name)}</div>`
      : '';

    const sampleLine = (off && okItems[0])
      ? DairiJuryoLib.buildLineText(off, DJ.ym, okItems[0], (DJ.batch && DJ.batch.issue_date) || '')
      : '（通知対象が入ると、ここに公式LINE文面の見本が出ます）';

    const approveHtml = `<div class="dj-approve ${approved ? 'ok' : ''}">
      <h4 style="margin:0 0 6px">${approved ? '✅ 会長承認済み（送信・印刷できます）' : '🔒 会長承認待ち（承認前は送信・コピーできません）'}</h4>
      ${approved
        ? `<p style="margin:4px 0 8px;font-size:13px">承認日時：${esc(String(DJ.batch.approved_at).slice(0, 16).replace('T', ' '))} ／ 金額や発行日を変更すると承認は自動で解除されます。</p>`
        : `<p style="margin:4px 0 8px;font-size:13px">利用者・保護者宛て（to C）の通知です。一覧と文面を会長が確認し、「承認する」を押した後にコピー・送信できます。</p>`}
      <details style="margin:6px 0"><summary style="cursor:pointer;font-weight:700;font-size:13px">公式LINE文面の見本（1人目）を見る</summary>
        <div class="dj-sample-msg">${esc(sampleLine)}</div>
      </details>
      <div class="dj-acts">
        ${(isChair() || isDemo())
          ? (approved
            ? `<button type="button" class="dj-btn danger" onclick="djApprove(false)" ${DJ.busy ? 'disabled' : ''}>承認を取り消す</button>`
            : `<button type="button" class="dj-btn" onclick="djApprove(true)" ${DJ.busy || !dateCheck.ok || !okItems.length ? 'disabled' : ''}>この一覧と文面で承認する（会長）</button>`)
          : `<span style="font-size:13px;color:#6b5200;font-weight:700">※承認ボタンは会長のみ押せます。</span>`}
        ${approved ? `<button type="button" class="dj-btn sec" onclick="djPrintAll()">A4通知書を全員分 印刷／PDF（${okItems.length}枚）</button>` : ''}
        ${approved && off && off.line_chat_url ? `<a class="dj-btn sec" href="${esc(off.line_chat_url)}" target="_blank" rel="noopener">公式LINEを開く（レオ）</a>` : ''}
      </div>
    </div>`;

    const rowActions = (it) => `
      <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
        <button type="button" class="dj-btn sec" style="padding:5px 9px;font-size:12px" onclick="djPreview('${it.id}')">通知書</button>
        <button type="button" class="dj-btn sec" style="padding:5px 9px;font-size:12px" onclick="djOpenEdit('${it.id}')">編集</button>
        <button type="button" class="dj-btn ${approved ? '' : 'dis'}" style="padding:5px 9px;font-size:12px" onclick="djCopyLine('${it.id}')" ${approved ? '' : 'disabled'}>LINE文面コピー</button>
        <label style="display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:700;margin:0;white-space:nowrap">
          <input type="checkbox" ${it.sent ? 'checked' : ''} ${approved ? '' : 'disabled'} onchange="djToggleSent('${it.id}', this.checked)"> 送信済
        </label>
      </div>`;

    const tableRows = okItems.map(it => `<tr>
      <td style="border-bottom:0"><b>${esc(DairiJuryoLib.recipientOf(off, it) || '（未入力）')}</b><br><small style="color:var(--sub)">${esc(it.target_name)}</small></td>
      <td class="r" style="border-bottom:0">${esc(DairiJuryoLib.yen(it.total_yen))}</td>
      <td class="r" style="border-bottom:0">${esc(DairiJuryoLib.yen(it.benefit_yen))}</td>
      <td class="r" style="border-bottom:0">${esc(DairiJuryoLib.yen(it.burden_yen))}</td>
      <td style="border-bottom:0">${srcTag(it.amount_source)}<br>${lineTag(off, it)}</td>
    </tr><tr class="dj-act-row"><td colspan="5">${rowActions(it)}</td></tr>`).join('');

    const mobileCards = okItems.map(it => `<div class="dj-mcard">
      <div class="dj-mcard-h">
        <div><b>${esc(DairiJuryoLib.recipientOf(off, it) || '（宛名未入力）')} 様</b><br><small style="color:var(--sub)">${esc(off ? off.target_label : '対象')}：${esc(it.target_name)}</small></div>
        <div style="text-align:right">${srcTag(it.amount_source)}<br>${lineTag(off, it)}</div>
      </div>
      <div class="dj-mcard-nums">
        <span><small>総費用額</small><b>${esc(DairiJuryoLib.yen(it.total_yen))}</b></span>
        <span><small>代理受領額</small><b>${esc(DairiJuryoLib.yen(it.benefit_yen))}</b></span>
        <span><small>利用者負担</small><b>${esc(DairiJuryoLib.yen(it.burden_yen))}</b></span>
      </div>
      ${rowActions(it)}
    </div>`).join('');

    const exclHtml = exclItems.length ? `<div class="dj-card" style="border-color:#f3b5ae;background:#fffafa">
      <h4 style="color:#a61b1b">⚠️ 返戻・保留（通知書を作りません・${exclItems.length}人）</h4>
      <p class="note" style="margin:0 0 8px">返戻・保留の方は法定代理受領通知の対象外です。再請求・入金確認後に改めて作成してください。</p>
      <table class="dj-t"><thead><tr><th>対象者</th><th>状態</th><th>理由</th><th></th></tr></thead><tbody>
        ${exclItems.map(it => `<tr>
          <td><b>${esc(it.target_name)}</b></td>
          <td><span class="dj-tag err">${it.status === 'henrei' ? '返戻' : '保留'}</span></td>
          <td>${esc(it.status_reason || '理由未入力')}</td>
          <td><button type="button" class="dj-btn sec" style="padding:5px 9px;font-size:12px" onclick="djOpenEdit('${it.id}')">編集</button></td>
        </tr>`).join('')}
      </tbody></table>
    </div>` : '';

    const missHtml = missItems.length ? `<div class="dj-card" style="border-color:#f0c36d;background:#fffdf5">
      <h4 style="color:#8a5300">📝 金額未確定・要確認（${missItems.length}人）</h4>
      <p class="note" style="margin:0 0 8px">金額を推測で埋めません。国保連の確認リストPDFを取り込むか、「編集」から確定額を入力してください。</p>
      <table class="dj-t"><thead><tr><th>対象者</th><th>理由</th><th>LINE連携</th><th></th></tr></thead><tbody>
        ${missItems.map(it => `<tr>
          <td><b>${esc(it.target_name)}</b></td>
          <td>${esc(it.status_reason || '金額未入力')}</td>
          <td>${lineTag(off, it)}</td>
          <td><button type="button" class="dj-btn sec" style="padding:5px 9px;font-size:12px" onclick="djOpenEdit('${it.id}')">金額を入力</button></td>
        </tr>`).join('')}
      </tbody></table>
    </div>` : '';

    let modalHtml = '';
    if (DJ.editId !== null) {
      const it = DJ.editId === 'new'
        ? { target_name: '', recipient_name: '', jukyusha_no: '', status: 'ok', status_reason: '', total_yen: '', benefit_yen: '', burden_yen: '', line_linked: DJ.office === 'leo' }
        : (DJ.items.find(x => String(x.id) === String(DJ.editId)) || {});
      modalHtml = `<div class="dj-modal-bg" onclick="if(event.target===this)djCloseModal()"><div class="dj-modal">
        <h4 style="margin:0 0 12px">${DJ.editId === 'new' ? '手入力で追加' : esc(it.target_name) + ' さんの編集'}</h4>
        <div class="dj-form-grid">
          <label>対象者名（児童名／本人名）<input id="dje_target" value="${esc(it.target_name || '')}"></label>
          <label>宛名（児は給付決定保護者／者は本人）<input id="dje_rec" value="${esc(it.recipient_name || '')}"></label>
          <label>受給者証番号（10桁・PDF照合用）<input id="dje_jukyu" value="${esc(it.jukyusha_no || '')}" inputmode="numeric" maxlength="10"></label>
          <label>状態<select id="dje_status">
            <option value="ok" ${it.status === 'ok' ? 'selected' : ''}>通知対象（確定）</option>
            <option value="henrei" ${it.status === 'henrei' ? 'selected' : ''}>返戻（通知しない）</option>
            <option value="horyu" ${it.status === 'horyu' ? 'selected' : ''}>保留（通知しない）</option>
            <option value="missing" ${it.status === 'missing' ? 'selected' : ''}>金額未確定</option>
          </select></label>
          <label>総費用額（10割・円）<input id="dje_total" type="number" min="0" value="${it.total_yen != null ? esc(it.total_yen) : ''}"></label>
          <label>法定代理受領額（給付費等・円）<input id="dje_benefit" type="number" min="0" value="${it.benefit_yen != null ? esc(it.benefit_yen) : ''}"></label>
          <label>利用者負担額（決定額・円）<input id="dje_burden" type="number" min="0" value="${it.burden_yen != null ? esc(it.burden_yen) : ''}"></label>
          <label>返戻・保留・未確定の理由<input id="dje_reason" value="${esc(it.status_reason || '')}" placeholder="例：返戻 PU43"></label>
        </div>
        <label style="display:inline-flex;align-items:center;gap:6px;margin:10px 0;font-size:14px">
          <input type="checkbox" id="dje_line" ${it.line_linked ? 'checked' : ''}> 公式LINE連携あり
        </label>
        <div class="dj-acts">
          <button type="button" class="dj-btn" onclick="djSaveItem()">保存する</button>
          <button type="button" class="dj-btn sec" onclick="djCloseModal()">閉じる</button>
        </div>
      </div></div>`;
    } else if (DJ.previewId !== null && off) {
      const it = DJ.items.find(x => String(x.id) === String(DJ.previewId));
      if (it) {
        modalHtml = `<div class="dj-modal-bg" onclick="if(event.target===this)djCloseModal()"><div class="dj-modal">
          <div class="dj-acts" style="justify-content:space-between;margin-top:0">
            <b>A4通知書プレビュー（1人1枚）</b>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="dj-btn ${approved ? '' : 'dis'}" onclick="djPrintOne('${it.id}')" ${approved ? '' : 'disabled'}>A4印刷／PDF</button>
              <button type="button" class="dj-btn sec ${approved ? '' : 'dis'}" onclick="djDownloadPdf('${it.id}')" ${approved ? '' : 'disabled'}>PDFファイル保存</button>
              <button type="button" class="dj-btn sec" onclick="djCloseModal()">閉じる</button>
            </div>
          </div>
          ${!approved ? '<p class="note" style="color:#8a5300">※会長承認前の確認用プレビューです。印刷・PDF保存・LINEコピーは承認後に有効になります。</p>' : ''}
          ${renderNoticeHtml(off, DJ.ym, it, (DJ.batch && DJ.batch.issue_date) || '')}
        </div></div>`;
      }
    }

    view.innerHTML = `<div class="dj">
      <div class="dj-top">
        <div>
          <button class="back" onclick="location.hash='#soumu'">← 総務へ</button>
          <h3>📄 法定代理受領通知</h3>
        </div>
        ${isDemo() ? '<span class="dj-tag drf">見本モード</span>' : ''}
      </div>
      <div class="dj-tabs">${tabsHtml}</div>
      <div class="dj-bar">
        <label>提供月 <input type="month" value="${esc(DJ.ym)}" onchange="djPickYm(this.value)"></label>
        <label>国保連 支払日 <input id="dj_pay_date" type="date" value="${esc((DJ.batch && DJ.batch.payment_date) || '')}"></label>
        <label>発行日（支払日以降） <input id="dj_issue_date" type="date" min="${esc(minD)}" value="${esc((DJ.batch && DJ.batch.issue_date) || '')}"></label>
        <button type="button" class="dj-btn sec" onclick="djSaveDates()" ${DJ.busy ? 'disabled' : ''}>日付を保存</button>
        <div style="width:100%">${offMeta}${!dateCheck.ok ? `<div style="font-size:12px;color:#b26a00;margin-top:4px">※${esc(dateCheck.reason)}</div>` : ''}</div>
      </div>

      ${DJ.msg ? `<div class="dj-msg ${DJ.msgErr ? 'err' : ''}">${esc(DJ.msg)}</div>` : ''}

      <div class="dj-card">
        <h4><span class="dj-step">1</span>金額を取り込む（推測で埋めません）</h4>
        <div class="dj-acts">
          <label class="dj-drop">📄 国保連「確認リスト」PDFを取り込む<input type="file" accept="application/pdf,.pdf" onchange="djImportPdf(this)"></label>
          <button type="button" class="dj-btn sec" onclick="djImportPortal()" ${DJ.busy ? 'disabled' : ''}>ポータル請求データから試算を読み込む</button>
          <button type="button" class="dj-btn sec" onclick="djOpenEdit('new')" ${DJ.busy ? 'disabled' : ''}>＋ 手入力で1件追加</button>
        </div>
        <p class="note" style="margin:4px 0 0">国保連PDFはブラウザ内で文字を読み取ります（外部送信しません）。請求データからの読み込みは「試算」表示になるため、必ず国保連の確定額と照合してください。</p>
      </div>

      <div class="dj-sum">
        <div class="dj-kpi"><small>通知対象</small><b>${okItems.length}人</b></div>
        <div class="dj-kpi"><small>返戻・保留</small><b>${exclItems.length}人</b></div>
        <div class="dj-kpi"><small>金額未確定</small><b>${missItems.length}人</b></div>
        <div class="dj-kpi"><small>紙で渡す（LINE未連携）</small><b>${lineNoCnt}人</b></div>
        <div class="dj-kpi"><small>送信済み</small><b>${sentCnt} / ${okItems.length}</b></div>
      </div>

      ${approveHtml}

      <div class="dj-card">
        <h4><span class="dj-step">2</span>通知対象の一覧（${okItems.length}人）</h4>
        ${DJ.loading ? '<p>読み込み中…</p>' : (!okItems.length
          ? '<p class="note">通知対象がまだありません。上の「確認リストPDF」または「ポータル請求データから試算を読み込む」を押してください。</p>'
          : `<div class="dj-twrap"><table class="dj-t"><thead><tr>
              <th>宛名／対象者</th><th class="r">総費用額（10割）</th><th class="r">法定代理受領額</th><th class="r">利用者負担額</th><th>根拠・LINE</th>
            </tr></thead><tbody>${tableRows}</tbody></table></div>
            <div class="dj-cards">${mobileCards}</div>`)}
      </div>

      ${exclHtml}
      ${missHtml}
      ${modalHtml}
    </div>`;
  }

  window.djPickOffice = function (key) {
    DJ.office = key;
    DJ.msg = '';
    DJ.editId = null;
    DJ.previewId = null;
    loadMonth();
  };

  window.djPickYm = function (ym) {
    if (!/^\d{4}-\d{2}$/.test(ym || '')) return;
    DJ.ym = ym;
    DJ.msg = '';
    DJ.editId = null;
    DJ.previewId = null;
    loadMonth();
  };

  async function renderDairiJuryo(sub) {
    if (!DJ.ym) DJ.ym = DairiJuryoLib.defaultTargetYm();
    if (sub && ['leo', 'chamu', 'kintoun'].includes(sub)) DJ.office = sub;
    const view = document.getElementById('view');
    if (view) view.innerHTML = '<div class="card"><p>読み込み中…</p></div>';
    const ok = await dairiJuryoCan();
    if (!ok) {
      if (view) view.innerHTML = '<button class="back" onclick="location.hash=\'\'">← トップへ</button><div class="card"><p>法定代理受領通知は、会長・事務・請求担当のみ開けます。</p></div>';
      return;
    }
    await loadMonth();
  }
  window.renderDairiJuryo = renderDairiJuryo;
})();
