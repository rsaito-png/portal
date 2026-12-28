// 給与下準備（#payroll）：給与入力一覧・打刻漏れ集計・確定単価マスタ
// 権限の本体は supabase/payroll_prep.sql の payroll_can()（会長と事務のみ）。
(function () {
  const ST = {
    year: 0,
    month: 0,
    tab: 'list',
    data: null,
    checkedMiss: {},
    editOverrideKey: null,
    editRateId: null,
    msg: '',
    msgKind: 'ok',
    busy: false,
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function comma(n) {
    if (n == null || n === '') return '0';
    const v = Math.trunc(Number(n) || 0);
    return (v < 0 ? '-' : '') + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function hm(min) {
    const m = Math.max(0, Math.trunc(Number(min) || 0));
    return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
  }
  function mdW(iso) {
    if (!iso || iso.length < 10) return '';
    const d = new Date(iso + 'T00:00:00+09:00');
    return (+iso.slice(5, 7)) + '/' + (+iso.slice(8, 10)) + '(' + '日月火水木金土'[d.getDay()] + ')';
  }
  function ymdW(iso) {
    if (!iso || iso.length < 10) return '';
    const d = new Date(iso + 'T00:00:00+09:00');
    return iso.slice(0, 4) + '年' + (+iso.slice(5, 7)) + '/' + (+iso.slice(8, 10)) + '(' + '日月火水木金土'[d.getDay()] + ')';
  }
  function defaultYM() {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'numeric' }).formatToParts(new Date());
    let y = +parts.find(p => p.type === 'year').value;
    let m = +parts.find(p => p.type === 'month').value - 1;
    if (m === 0) { m = 12; y -= 1; }
    return { y, m };
  }
  function monthOptions(curY, curM) {
    const now = defaultYM();
    const list = [];
    let y = now.y, m = now.m + 2;
    if (m > 12) { m -= 12; y += 1; }
    for (let i = 0; i < 14; i++) {
      list.push({ y, m });
      m -= 1;
      if (m === 0) { m = 12; y -= 1; }
    }
    if (!list.some(x => x.y === curY && x.m === curM)) list.unshift({ y: curY, m: curM });
    return list;
  }

  const PAY_META = {
    fixed: { label: '定額', cls: 'k-fix' },
    hourly: { label: '通常時給', cls: 'k-hr' },
    hourly_band: { label: '時間帯別時給', cls: 'k-band' },
    executive: { label: '役員報酬', cls: 'k-yaku' },
    unpaid: { label: '無給', cls: 'k-zero' },
  };
  const MISS_META = {
    in_only: { no: '①', cls: 'b1', label: '出勤のみ', why: '出勤の打刻だけで、退勤がありません' },
    out_only: { no: '②', cls: 'b2', label: '退勤のみ', why: '退勤の打刻だけで、出勤がありません' },
    shift_no_punch: { no: '③', cls: 'b3', label: 'シフトあり未打刻', why: 'シフトがある日ですが、打刻がありません（休み・有給を除く）' },
    overlong: { no: '④', cls: 'b4', label: '長時間・日付跨ぎ', why: '14時間を超えるか、日付をまたいでいます' },
  };

  function missKey(x) { return x.staff_key + '|' + x.date + '|' + x.kind; }
  function missPreviewText(x) {
    const m = +(x.date || '').slice(5, 7);
    const d = +(x.date || '').slice(8, 10);
    const k = x.kind === 'in_only' ? '出勤のみ' : x.kind === 'out_only' ? '退勤のみ' : x.kind === 'shift_no_punch' ? '未打刻' : '長時間・日付跨ぎ';
    return m + '月' + d + '日の打刻が漏れています（' + k + '）。実際の出退勤時刻をご確認のうえ、ポータルから打刻修正申請をお願いします。';
  }

  function injectCss() {
    if (document.getElementById('payroll_css')) return;
    const st = document.createElement('style');
    st.id = 'payroll_css';
    st.textContent = `
.pr-wrap{--ink:#21302a;--sub:#4f6157;--g:#2f7350;--g2:#245c40;--card:#fffefa;--line:#e2d9c4;--red:#c4452c;--night:#2c3a6b;--gold:#e9b949;--disp:"Kaisei Opti","Noto Serif CJK JP",serif;--shadow:0 10px 22px -16px rgba(33,48,42,.45),0 0 0 1px rgba(33,48,42,.05);color:var(--ink);max-width:1216px;margin:0 auto}
.pr-wrap .num{font-variant-numeric:tabular-nums}
.pr-title-row{display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap;margin:10px 0 14px}
.pr-title{font-family:var(--disp);font-size:28px;margin:0;display:flex;align-items:center;gap:12px;letter-spacing:.04em}
.pr-seal{flex:none;width:44px;height:44px;border-radius:9px;background:var(--red);color:#fff6e4;display:grid;place-items:center;font-family:var(--disp);font-size:14px;line-height:1.05;letter-spacing:.05em;transform:rotate(-4deg);box-shadow:inset 0 0 0 2px rgba(255,246,228,.55),0 2px 0 rgba(0,0,0,.08);text-align:center}
.pr-title small{display:block;font-family:inherit;font-weight:500;font-size:13px;color:var(--sub);letter-spacing:0;margin-top:2px}
.pr-period{display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:8px 12px;box-shadow:var(--shadow)}
.pr-corp{font-size:12px;font-weight:700;color:#fff;background:var(--g);border-radius:6px;padding:2px 8px}
.pr-period select{width:auto;min-width:140px;margin:0;font-weight:700;font-size:15px;border:1.5px solid var(--line);border-radius:10px;padding:5px 10px;background:#fff;color:var(--ink)}
.pr-arrow{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px;color:var(--sub)}
.pr-arrow b{color:var(--ink)}
.pr-pay{background:#fdf4dc;border:1px solid #ecd28a;border-radius:10px;padding:4px 10px;font-weight:700;color:#6b4e0c;font-size:13.5px}
.pr-pay-warn{background:#fdecea;border:1px solid #e7a596;border-radius:10px;padding:4px 10px;font-weight:700;color:#9c3420;font-size:12.5px}
.pr-kpis{display:grid;grid-template-columns:repeat(4,1fr) auto;gap:12px;margin-bottom:14px;align-items:stretch}
.pr-kpi{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:12px 15px 10px;box-shadow:var(--shadow);position:relative;overflow:hidden}
.pr-kpi::before{content:"";position:absolute;left:0;top:0;bottom:0;width:5px;background:var(--g)}
.pr-kpi.warn::before{background:var(--red)}
.pr-kpi.gold::before{background:var(--gold)}
.pr-kpi .k{font-size:12.5px;color:var(--sub);font-weight:700}
.pr-kpi .v{font-family:var(--disp);font-size:28px;line-height:1.2;margin-top:2px}
.pr-kpi .v small{font-size:14px;margin-left:3px;color:var(--sub)}
.pr-kpi.warn .v{color:var(--red)}
.pr-kpi .s{font-size:11.5px;color:var(--sub)}
.pr-kpi-act{display:flex;flex-direction:column;gap:8px;justify-content:center}
.pr-btn{width:auto!important;margin:0!important;font-weight:700;border-radius:999px!important;padding:8px 16px!important;border:1.5px solid var(--line)!important;background:#fff!important;color:var(--ink)!important;white-space:nowrap;font-size:13.5px!important;cursor:pointer;line-height:1.3}
.pr-btn.pri{background:var(--g)!important;border-color:var(--g)!important;color:#fff!important;box-shadow:0 3px 0 var(--g2)!important}
.pr-btn.red{background:var(--red)!important;border-color:var(--red)!important;color:#fff!important;box-shadow:0 3px 0 #9c3420!important}
.pr-btn.sm{padding:4px 10px!important;font-size:12px!important}
.pr-btn:disabled{opacity:.45;cursor:not-allowed}
.pr-tabs{display:flex;gap:6px;align-items:flex-end;margin:4px 0 0;padding-left:6px}
.pr-tab{width:auto!important;margin:0!important;padding:8px 18px 9px!important;border:1px solid var(--line)!important;border-bottom:0!important;border-radius:14px 14px 0 0!important;background:#efe7d4!important;color:var(--sub)!important;font-weight:700;font-size:14px!important;position:relative;top:1px;cursor:pointer}
.pr-tab.on{background:var(--card)!important;color:var(--ink)!important;box-shadow:0 -3px 0 var(--g) inset!important}
.pr-tab .n{font-size:11px;color:var(--sub);margin-left:6px;font-weight:500}
.pr-panel{background:var(--card);border:1px solid var(--line);border-radius:20px;box-shadow:var(--shadow);overflow:hidden;margin-bottom:16px}
.pr-msg{padding:10px 14px;border-radius:12px;margin:0 0 12px;font-size:13.5px;font-weight:700}
.pr-msg.ok{background:#e6f0e9;color:#245c40;border:1px solid #b8d3c1}
.pr-msg.err{background:#fdecea;color:#9c3420;border:1px solid #e7a596}
.pr-alert{border-color:#ecc9bf}
.pr-ah{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 18px;background:linear-gradient(90deg,#fbe9e3,#fff6ef);border-bottom:1px solid #ecc9bf}
.pr-ah h2,.pr-sh h2{font-family:var(--disp);font-size:19px;margin:0;letter-spacing:.03em}
.pr-ah .cnt{color:var(--red);font-family:var(--disp);font-size:21px;margin-left:6px}
.pr-legend{display:flex;gap:6px;flex-wrap:wrap}
.pr-bd{display:inline-flex;align-items:center;gap:4px;border-radius:999px;padding:2px 8px;font-size:11.5px;font-weight:700;white-space:nowrap;border:1.5px solid}
.pr-bd i{font-style:normal;font-family:var(--disp)}
.b1{color:#9c3420;background:#fdecea;border-color:#e7a596}
.b2{color:#7a4a08;background:#fff3d6;border-color:#e6c06a}
.b3{color:#2c3a6b;background:#e9ecf8;border-color:#a9b3dc}
.b4{color:#5b3a86;background:#f1eaf8;border-color:#c3aede}
.pr-miss-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;padding:14px 18px 6px}
.pr-miss{border:1px solid var(--line);border-radius:14px;padding:10px 12px;background:#fff;display:flex;flex-direction:column;gap:5px}
.pr-miss .top{display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap}
.pr-miss .nm{font-weight:700;font-size:14.5px}
.pr-miss .dt{font-size:12.5px;color:var(--sub)}
.pr-miss .why{font-size:12px;line-height:1.45}
.pr-miss label{font-size:12px;color:var(--sub);display:flex;align-items:center;gap:5px;margin-top:auto;cursor:pointer}
.pr-miss input[type=checkbox]{width:16px!important;height:16px!important;margin:0!important;accent-color:var(--g)}
.pr-af{display:grid;grid-template-columns:1fr auto;gap:14px;align-items:center;padding:10px 18px 14px}
.pr-tmpl{border:1px dashed #c9b98f;border-radius:12px;background:#fffaf0;padding:8px 12px;font-size:12.5px}
.pr-tmpl b{color:var(--sub);font-size:11.5px;display:block;margin-bottom:2px}
.pr-send{display:flex;flex-direction:column;align-items:flex-end;gap:4px}
.pr-send small{font-size:11px;color:var(--sub)}
.pr-sh{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 18px;border-bottom:1px solid var(--line)}
.pr-sh .note{font-size:12px;color:var(--sub)}
.pr-rules{display:flex;gap:6px;flex-wrap:wrap;padding:10px 18px 6px}
.pr-rules span{font-size:11.5px;background:#f3efe3;border:1px solid var(--line);border-radius:999px;padding:2px 9px;color:var(--sub)}
.pr-tbl{width:100%;border-collapse:separate;border-spacing:0;font-size:13px;background:transparent}
.pr-tbl thead th{background:#f3efe3;color:var(--sub);font-size:11.5px;font-weight:700;text-align:right;padding:8px 7px;border-bottom:2px solid #d8ccb2;white-space:nowrap;line-height:1.3}
.pr-tbl thead th small{display:block;font-weight:500;font-size:10px;opacity:.85}
.pr-tbl thead th.l,.pr-tbl tbody td.l,.pr-tbl tfoot td.l{text-align:left}
.pr-tbl tbody td{padding:9px 7px;border-bottom:1px solid #ece3d0;text-align:right;vertical-align:top;white-space:nowrap}
.pr-tbl tbody td.l{white-space:normal}
.pr-tbl tbody tr:nth-child(even) td{background:#fdfaf2}
.pr-tbl tbody tr.flag td:first-child{box-shadow:inset 4px 0 0 var(--red)}
.pr-tbl tfoot td{padding:10px 7px;text-align:right;font-weight:700;background:#eef3ea;border-top:2px solid #c9d8c6;white-space:nowrap}
.pr-nm{font-weight:700;font-size:14.5px;white-space:nowrap}
.pr-kubun{display:inline-block;border-radius:6px;padding:1px 7px;font-size:11.5px;font-weight:700;white-space:nowrap}
.k-fix{background:#e6f0e9;color:var(--g2)}
.k-band{background:#f1eaf8;color:#5b3a86}
.k-hr{background:#e9ecf8;color:var(--night)}
.k-yaku{background:#ece8e1;color:#4a4036}
.k-zero{background:#f1f1ee;color:#666}
.pr-sub{display:block;font-size:11px;color:var(--sub);margin-top:2px;font-weight:500}
.pr-tags{display:flex;flex-direction:column;gap:2px;align-items:flex-end;margin-top:3px}
.pr-tag{font-size:10.5px;border-radius:5px;padding:0 6px;white-space:nowrap;display:inline-block}
.pr-tag.am{background:#fdf0d8;color:#7a4a08}
.pr-tag.pm{background:#e8eef6;color:#2c3a6b}
.pr-carry{font-size:10px;color:var(--g2);background:#e6f0e9;border-radius:4px;padding:0 4px;margin-left:3px;font-weight:700}
.pr-ded{color:var(--red)}
.pr-mute{color:#9a9184}
.pr-memo{font-size:12px;line-height:1.45;min-width:170px}
.pr-cards{display:none}
.pr-mgrid{display:grid;grid-template-columns:1.45fr 1fr}
.pr-mgrid .left{border-right:1px solid var(--line);overflow-x:auto}
.pr-hist{padding:12px 16px}
.pr-hist h3{font-family:var(--disp);font-size:15px;margin:0 0 8px}
.pr-hist ol{list-style:none;margin:0;padding:0 0 0 14px;border-left:2px solid #e2d3ad}
.pr-hist li{position:relative;padding:0 0 9px 10px;font-size:12.5px;line-height:1.45}
.pr-hist li::before{content:"";position:absolute;left:-20px;top:6px;width:10px;height:10px;border-radius:50%;background:var(--gold);border:2px solid #fffefa}
.pr-hist li time{display:block;font-size:11px;color:var(--sub)}
.pr-st{font-size:11px;border-radius:999px;padding:1px 7px;font-weight:700;white-space:nowrap;display:inline-block}
.pr-st.ok{background:#e6f0e9;color:var(--g2)}
.pr-st.wait{background:#fff3d6;color:#7a4a08;border:1px solid #e6c06a}
.pr-form{background:#fffaf0;border-top:1px solid var(--line);padding:14px 18px}
.pr-form h4{font-family:var(--disp);margin:0 0 10px;font-size:16px}
.pr-fgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.pr-fgrid label{display:flex;flex-direction:column;gap:3px;font-size:12px;font-weight:700;color:var(--sub)}
.pr-fgrid input,.pr-fgrid select,.pr-fgrid textarea{width:100%!important;margin:0!important;padding:7px 9px!important;font-size:14px!important;border:1.5px solid var(--line)!important;border-radius:8px!important;background:#fff!important}
.pr-fgrid .full{grid-column:1/-1}
.pr-fact{display:flex;gap:8px;justify-content:flex-end;margin-top:10px}
@media (max-width:760px){
  .pr-title{font-size:23px}
  .pr-kpis{grid-template-columns:1fr 1fr;gap:8px}
  .pr-kpi .v{font-size:24px}
  .pr-kpi-act{grid-column:1/-1;flex-direction:row}
  .pr-kpi-act .pr-btn{flex:1;text-align:center}
  .pr-miss-grid{grid-template-columns:1fr;padding:10px}
  .pr-af{grid-template-columns:1fr;padding:10px}
  .pr-send{align-items:stretch}
  .pr-tbl.pc{display:none}
  .pr-cards{display:flex;flex-direction:column;gap:10px;padding:10px}
  .pr-card{border:1px solid var(--line);border-radius:16px;background:#fff;overflow:hidden}
  .pr-card.flag{border-color:#e7a596;box-shadow:inset 4px 0 0 var(--red)}
  .pr-card .ch{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 12px 9px 14px;background:#fbf7ee;border-bottom:1px solid #ece3d0}
  .pr-card .ch .pay{text-align:right}
  .pr-card .ch .pay small{display:block;font-size:10.5px;color:var(--sub)}
  .pr-card .ch .pay b{font-family:var(--disp);font-size:19px}
  .pr-card dl{display:grid;grid-template-columns:repeat(3,1fr);margin:0;padding:8px 12px 4px 14px;gap:6px 8px}
  .pr-card dt{font-size:10.5px;color:var(--sub);font-weight:700}
  .pr-card dd{margin:0;font-size:13px;font-weight:700}
  .pr-card .cm{margin:4px 12px 10px 14px;font-size:12px;line-height:1.45;background:#f8f4ea;border-radius:8px;padding:6px 8px}
  .pr-card.flag .cm{background:#fdf1ee}
  .pr-tot{margin:0 10px 10px;border-radius:14px;background:#eef3ea;border:1px solid #c9d8c6;padding:10px 12px;display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;font-size:12.5px}
  .pr-tot b{float:right}
  .pr-tot .big{grid-column:1/-1;font-size:14px;font-weight:700;border-top:1px dashed #b9ccb5;padding-top:5px;margin-top:3px}
  .pr-mgrid{grid-template-columns:1fr}
  .pr-mgrid .left{border-right:0;border-bottom:1px solid var(--line)}
  .pr-fgrid{grid-template-columns:1fr}
}
@media print{.back,.pr-kpi-act,.pr-tabs,.pr-btn,.pr-send,.pr-form{display:none!important}}
`;
    document.head.appendChild(st);
  }

  async function rpc(name, body) {
    return sb('rpc/' + name, { method: 'POST', body: JSON.stringify(body || {}) });
  }

  function demoData(y, m) {
    const ym = y + '-' + String(m).padStart(2, '0');
    return {
      year: y, month: m, year_month: ym,
      period_start: ym + '-01', period_end: ym + '-31',
      pay_date: (m === 12 ? y + 1 : y) + '-' + String(m === 12 ? 1 : m + 1).padStart(2, '0') + '-15',
      pay_date_prev_biz: (m === 12 ? y + 1 : y) + '-' + String(m === 12 ? 1 : m + 1).padStart(2, '0') + '-15',
      pay_date_needs_confirm: false, pay_date_reason: '', generated_at: '見本',
      kpi: { staff_count: 3, cnt_fixed: 1, cnt_hourly: 1, cnt_exec: 1, cnt_unpaid: 0, miss_count: 1, miss_staff_count: 1, sum_base: 290000, sum_transport: 5400, sum_other_allowance: 0, sum_deduction: 4800, sum_net: 290600 },
      misses: [{ staff_key: 'DEMO2', user_id: null, staff_name: '見本 花子', date: ym + '-09', kind: 'in_only', label: '出勤のみ', detail: '出勤 09:00 ／ 退勤 —', todo_status: null }],
      rows: [
        { id: 1, staff_key: 'DEMO1', display_name: '見本 太郎', pay_type: 'fixed', base_amount: 120000, band_rules: null, transport_mode: 'none', transport_unit: 0, lunch_deduct_mode: 'chamu_shift', lunch_unit: 300, ignore_punches: true, in_service: true, is_prorated: false, work_days: 16, lunch_days: 16, total_minutes: 0, band_minutes: {}, base_estimate: 120000, transport_estimate: 0, other_allowance: 0, lunch_deduction: 4800, other_deduction: 0, total_deduction: 4800, net_estimate: 115200, master_notes: '見本データ', month_memo: '', misses: [] },
        { id: 2, staff_key: 'DEMO2', display_name: '見本 花子', pay_type: 'hourly_band', base_amount: 1100, band_rules: [{ start: '07:00', end: '09:30', rate: 1400 }, { default: true, rate: 1100 }], transport_mode: 'per_day', transport_unit: 300, lunch_deduct_mode: 'none', lunch_unit: 300, ignore_punches: false, in_service: true, is_prorated: false, work_days: 18, lunch_days: 0, total_minutes: 4320, band_minutes: { '07:00-09:30': 2160, 'その他': 2160 }, base_estimate: 90000, transport_estimate: 5400, other_allowance: 0, lunch_deduction: 0, other_deduction: 0, total_deduction: 0, net_estimate: 95400, master_notes: '', month_memo: '', misses: [{ date: ym + '-09', kind: 'in_only', label: '出勤のみ' }] },
        { id: 3, staff_key: 'DEMO3', display_name: '見本 役員', pay_type: 'executive', base_amount: 80000, band_rules: null, transport_mode: 'none', transport_unit: 0, lunch_deduct_mode: 'none', lunch_unit: 300, ignore_punches: true, in_service: true, is_prorated: false, work_days: 0, lunch_days: 0, total_minutes: 0, band_minutes: {}, base_estimate: 80000, transport_estimate: 0, other_allowance: 0, lunch_deduction: 0, other_deduction: 0, total_deduction: 0, net_estimate: 80000, master_notes: '総合振込', month_memo: '', misses: [] },
      ],
      rates: [], history: [],
    };
  }

  function formatRateText(r) {
    if (r.pay_type === 'unpaid') return '無給 0円';
    if (r.pay_type === 'hourly_band' && Array.isArray(r.band_rules)) {
      return r.band_rules.map(b => b.default ? '他 ' + comma(b.rate) : b.start + '–' + b.end + ' ' + comma(b.rate)).join(' ／ ');
    }
    if (r.pay_type === 'hourly') return '時給 ' + comma(r.base_amount);
    return '月 ' + comma(r.base_amount);
  }
  function formatRateHtml(r) {
    if (r.pay_type === 'unpaid') return '<span class="pr-mute">0</span>';
    if (r.pay_type === 'hourly_band' && Array.isArray(r.band_rules)) {
      return r.band_rules.map(b => '<span class="pr-tag ' + (b.default ? 'pm' : 'am') + '">' + (b.default ? '他' : '早') + ' ' + comma(b.rate) + '</span>').join(' ') + '<span class="pr-carry">踏襲</span>';
    }
    const prefix = r.pay_type === 'hourly' ? '時給 ' : '月 ';
    return prefix + comma(r.base_amount) + '<span class="pr-carry">踏襲</span>';
  }
  function formatBandMinutesText(bm) {
    if (!bm || typeof bm !== 'object') return '';
    return Object.keys(bm).filter(k => bm[k] > 0).map(k => k + ' ' + hm(bm[k])).join(' / ');
  }

  function downloadCsv() {
    if (!ST.data) return;
    const header = ['氏名', '給与区分', '出勤日数', '勤務時間', '時間帯内訳', '単価', '支給額目安', '交通費', 'その他手当', '昼食代等控除', '差引支給目安', '打刻漏れ・備考'];
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const lines = [header.map(q).join(',')];
    for (const r of ST.data.rows) {
      const pm = PAY_META[r.pay_type] || { label: r.pay_type };
      const missTxt = (r.misses || []).map(x => mdW(x.date) + ' ' + x.label).join('・');
      const note = [missTxt, r.month_memo, r.master_notes].filter(Boolean).join(' / ');
      lines.push([
        r.display_name,
        pm.label,
        r.ignore_punches && r.lunch_deduct_mode !== 'chamu_shift' ? '' : r.work_days,
        r.pay_type === 'hourly' || r.pay_type === 'hourly_band' ? hm(r.total_minutes) : '',
        formatBandMinutesText(r.band_minutes),
        formatRateText(r),
        r.base_estimate,
        r.transport_estimate,
        r.other_allowance,
        r.total_deduction,
        r.net_estimate,
        note,
      ].map(q).join(','));
    }
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '給与下準備_' + ST.data.year_month + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function loadSummary() {
    if (typeof DEMO !== 'undefined' && DEMO) {
      ST.data = demoData(ST.year, ST.month);
      initChecks();
      draw();
      return;
    }
    $('view').innerHTML = '<button class="back" onclick="location.hash=\'#soumu\'">← 総務へ</button><p>集計を読み込み中…</p>';
    try {
      ST.data = await rpc('payroll_month_summary', { p_year: ST.year, p_month: ST.month });
      initChecks();
      draw();
    } catch (e) {
      $('view').innerHTML = '<button class="back" onclick="location.hash=\'#soumu\'">← 総務へ</button><h3>💰 給与下準備</h3><p>' + esc(e.message || '読み込めませんでした（会長と事務だけが利用できます）') + '</p>';
    }
  }

  function initChecks() {
    ST.checkedMiss = {};
    for (const x of (ST.data && ST.data.misses) || []) {
      ST.checkedMiss[missKey(x)] = !!(x.user_id && !x.todo_status);
    }
  }

  function renderOverrideForm(r) {
    const ov = r.override || {};
    return `<div class="pr-form" id="pr_ov_form">
      <h4>月次調整：${esc(r.display_name)}（${esc(ST.data.year_month)}分）</h4>
      <div class="pr-fgrid">
        <label>実費交通費（円・空欄で0）<input type="number" id="pr_ov_tr" min="0" value="${ov.transport_actual != null ? ov.transport_actual : ''}" placeholder="${r.transport_mode === 'actual' ? '実費を入力' : '実費モード時のみ有効'}"></label>
        <label>その他手当（処遇改善など・円）<input type="number" id="pr_ov_al" min="0" value="${ov.other_allowance || 0}"></label>
        <label>日割り・基本給の上書き（円・空欄で自動）<input type="number" id="pr_ov_pr" min="0" value="${ov.prorate_override != null ? ov.prorate_override : ''}" placeholder="自動計算のまま"></label>
        <label>その他控除（円）<input type="number" id="pr_ov_de" min="0" value="${ov.other_deduction || 0}"></label>
        <label class="full">月次備考（この月だけ表示・単価マスタは変わりません）<input type="text" id="pr_ov_memo" value="${esc(ov.memo || '')}" placeholder="例：有給1日、実費精算済み など"></label>
      </div>
      <div class="pr-fact">
        <button class="pr-btn" onclick="window._prCancelOv()">閉じる</button>
        <button class="pr-btn pri" onclick="window._prSaveOv('${esc(r.staff_key)}')">この月の調整を保存</button>
      </div>
    </div>`;
  }

  function renderRateForm() {
    const isNew = ST.editRateId === 'new';
    const cur = isNew ? {
      staff_key: '', display_name: '', pay_type: 'fixed', base_amount: 0,
      band_rules: null, transport_mode: 'none', transport_unit: 0,
      lunch_deduct_mode: 'none', lunch_unit: 300, ignore_punches: true,
      hire_date: '', retire_date: '', active: true, notes: ''
    } : ((ST.data && ST.data.rates) || []).find(x => x.id === ST.editRateId);
    if (!cur) return '';
    return `<div class="pr-form" id="pr_rate_form">
      <h4>${isNew ? '確定単価マスタへ職員を追加' : '確定単価の変更：' + esc(cur.display_name)}</h4>
      <div class="pr-fgrid">
        ${isNew ? '<label>職員キー（打刻ID等）<input type="text" id="pr_r_key" value="" placeholder="例：L009 / ext:name"></label>' : ''}
        <label>表示氏名<input type="text" id="pr_r_name" value="${esc(cur.display_name)}"></label>
        <label>給与区分<select id="pr_r_type">
          ${Object.keys(PAY_META).map(k => '<option value="' + k + '"' + (cur.pay_type === k ? ' selected' : '') + '>' + PAY_META[k].label + '</option>').join('')}
        </select></label>
        <label>基本単価（月額または時給・円）<input type="number" id="pr_r_base" min="0" value="${cur.base_amount || 0}"></label>
        <label>交通費の計算<select id="pr_r_tm">
          <option value="none"${cur.transport_mode === 'none' ? ' selected' : ''}>なし</option>
          <option value="per_day"${cur.transport_mode === 'per_day' ? ' selected' : ''}>1日単価×出勤日数</option>
          <option value="actual"${cur.transport_mode === 'actual' ? ' selected' : ''}>実費（月次調整で入力）</option>
        </select></label>
        <label>交通費1日単価（円）<input type="number" id="pr_r_tu" min="0" value="${cur.transport_unit || 0}"></label>
        <label>昼食代控除<select id="pr_r_lm">
          <option value="none"${cur.lunch_deduct_mode === 'none' ? ' selected' : ''}>なし</option>
          <option value="chamu_shift"${cur.lunch_deduct_mode === 'chamu_shift' ? ' selected' : ''}>茶夢配置表の出勤日数×単価</option>
        </select></label>
        <label>昼食代単価（円）<input type="number" id="pr_r_lu" min="0" value="${cur.lunch_unit != null ? cur.lunch_unit : 300}"></label>
        <label>打刻を集計するか<select id="pr_r_ig">
          <option value="false"${!cur.ignore_punches ? ' selected' : ''}>打刻から集計する</option>
          <option value="true"${cur.ignore_punches ? ' selected' : ''}>打刻を見ずに定額</option>
        </select></label>
        <label>入社日（日割り用・任意）<input type="date" id="pr_r_hire" value="${esc(cur.hire_date || '')}"></label>
        <label>退職日（日割り用・任意）<input type="date" id="pr_r_ret" value="${esc(cur.retire_date || '')}"></label>
        <label>在籍状態<select id="pr_r_act">
          <option value="true"${cur.active !== false ? ' selected' : ''}>有効（一覧に出す）</option>
          <option value="false"${cur.active === false ? ' selected' : ''}>無効（退職済など）</option>
        </select></label>
        <label class="full">時間帯別ルール（JSON・時間帯別時給のときのみ）<input type="text" id="pr_r_band" value="${esc(cur.band_rules ? JSON.stringify(cur.band_rules) : '')}" placeholder='[{"start":"07:00","end":"09:30","rate":1400},{"default":true,"rate":1100}]'></label>
        <label class="full">備考<input type="text" id="pr_r_notes" value="${esc(cur.notes || '')}"></label>
        <label class="full">変更理由（必須・履歴に残ります）<input type="text" id="pr_r_reason" value="" placeholder="例：会長承認によりフリーウェイ確定単価を反映"></label>
      </div>
      <div class="pr-fact">
        <button class="pr-btn" onclick="window._prCancelRate()">閉じる</button>
        <button class="pr-btn pri" onclick="window._prSaveRate(${isNew ? 'null' : cur.id})">確認して保存（履歴に記録）</button>
      </div>
    </div>`;
  }

  function draw() {
    injectCss();
    const d = ST.data;
    if (!d) return;
    const k = d.kpi || {};
    const misses = d.misses || [];
    const selectedMisses = misses.filter(x => ST.checkedMiss[missKey(x)]);
    const previewMiss = selectedMisses[0] || misses[0] || null;
    const opts = monthOptions(d.year, d.month).map(o => '<option value="' + o.y + '-' + o.m + '"' + (o.y === d.year && o.m === d.month ? ' selected' : '') + '>' + o.y + '年' + o.m + '月分</option>').join('');

    const payBadge = d.pay_date_needs_confirm
      ? '<span class="pr-pay-warn">支払 ' + ymdW(d.pay_date) + '（' + esc(d.pay_date_reason) + '）→ 前営業日 ' + mdW(d.pay_date_prev_biz) + ' 要確認</span>'
      : '<span class="pr-pay">支払 ' + ymdW(d.pay_date) + '</span>';

    const msgHtml = ST.msg ? '<div class="pr-msg ' + ST.msgKind + '">' + esc(ST.msg) + '</div>' : '';

    let missHtml = '';
    if (misses.length) {
      missHtml = `<section class="pr-panel pr-alert">
        <div class="pr-ah">
          <h2>打刻漏れの改め<span class="cnt num">${misses.length}件</span></h2>
          <div class="pr-legend">
            <span class="pr-bd b1"><i>①</i>出勤のみ</span>
            <span class="pr-bd b2"><i>②</i>退勤のみ</span>
            <span class="pr-bd b3"><i>③</i>シフトあり未打刻</span>
            <span class="pr-bd b4"><i>④</i>長時間・日付跨ぎ</span>
          </div>
        </div>
        <div class="pr-miss-grid">${misses.map(x => {
          const mm = MISS_META[x.kind] || MISS_META.in_only;
          const mk = missKey(x);
          const sent = x.todo_status === 'open' || x.todo_status === 'doing';
          const done = x.todo_status === 'done';
          const chk = !!ST.checkedMiss[mk];
          const foot = sent ? '<span class="pr-st wait">私への依頼へ送付済</span>'
            : done ? '<span class="pr-st ok">依頼済（完了）</span>'
            : !x.user_id ? '<span class="pr-sub">アカウント未紐付</span>'
            : '<label><input type="checkbox" ' + (chk ? 'checked' : '') + ' onchange="window._prToggleMiss(\'' + esc(mk) + '\', this.checked)">依頼に含める</label>';
          return '<div class="pr-miss">'
            + '<div class="top"><span class="nm">' + esc(x.staff_name) + '</span><span class="pr-bd ' + mm.cls + '"><i>' + mm.no + '</i>' + mm.label + '</span></div>'
            + '<div class="dt num">' + mdW(x.date) + '　' + esc(x.detail) + '</div>'
            + '<div class="why">' + mm.why + '</div>'
            + foot + '</div>';
        }).join('')}</div>
        <div class="pr-af">
          <div class="pr-tmpl"><b>「私への依頼」に出る定型文（プレビュー）</b>${previewMiss ? esc(missPreviewText(previewMiss)) : '送る対象を選んでください'}</div>
          <div class="pr-send">
            <button class="pr-btn red" ${selectedMisses.length && !ST.busy ? '' : 'disabled'} onclick="window._prSendMisses()">私への依頼へ一括送付（${selectedMisses.length}件）</button>
            <small>押すと確認画面が出ます。自動では送りません</small>
          </div>
        </div>
      </section>`;
    } else {
      missHtml = `<section class="pr-panel" style="padding:12px 18px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
        <div style="font-weight:700;color:#245c40">✅ ${d.month}月分の打刻漏れはありません</div>
        <div class="pr-legend"><span class="pr-bd b1"><i>①</i>出勤のみ 0</span><span class="pr-bd b2"><i>②</i>退勤のみ 0</span><span class="pr-bd b3"><i>③</i>未打刻 0</span><span class="pr-bd b4"><i>④</i>長時間 0</span></div>
      </section>`;
    }

    const ovRow = ST.editOverrideKey ? d.rows.find(r => r.staff_key === ST.editOverrideKey) : null;
    const pcRows = d.rows.map(r => {
      const pm = PAY_META[r.pay_type] || { label: r.pay_type, cls: 'k-zero' };
      const hasMiss = (r.misses || []).length > 0;
      const subKubun = r.is_prorated ? '日割り対象'
        : r.lunch_deduct_mode === 'chamu_shift' ? '茶夢配置表'
        : r.ignore_punches && r.pay_type === 'fixed' ? '打刻を見ない' : '';
      const dayTxt = (!r.in_service || (r.ignore_punches && r.lunch_deduct_mode !== 'chamu_shift'))
        ? '<span class="pr-mute">—</span>'
        : r.work_days + '日' + (r.lunch_deduct_mode === 'chamu_shift' ? '<span class="pr-sub">茶夢配置表</span>' : '');
      let timeHtml = '<span class="pr-mute">—</span>';
      if (r.in_service && (r.pay_type === 'hourly' || r.pay_type === 'hourly_band')) {
        const bm = r.band_minutes || {};
        const bTags = Object.keys(bm).filter(bk => bm[bk] > 0).map(bk => '<span class="pr-tag ' + (bk === 'その他' ? 'pm' : 'am') + '">' + esc(bk) + '　' + hm(bm[bk]) + '</span>').join('');
        timeHtml = hm(r.total_minutes) + (bTags ? '<div class="pr-tags">' + bTags + '</div>' : '');
      }
      const trSub = r.transport_mode === 'per_day' && r.transport_unit > 0 ? '<span class="pr-sub">' + comma(r.transport_unit) + '×' + r.work_days + '日</span>'
        : r.transport_mode === 'actual' ? '<span class="pr-sub">実費</span>' : '';
      const dedSub = r.lunch_deduction > 0 ? '<span class="pr-sub">' + comma(r.lunch_unit) + '×' + r.lunch_days + '日</span>' : '';
      const baseSub = r.override && r.override.prorate_override != null ? '<span class="pr-sub">手動上書き</span>'
        : r.is_prorated ? '<span class="pr-sub">' + comma(r.base_amount) + '×' + r.active_days + '/' + r.days_in_month + '</span>' : '';
      const missBadges = (r.misses || []).map(x => {
        const mm = MISS_META[x.kind] || MISS_META.in_only;
        return '<span class="pr-bd ' + mm.cls + '"><i>' + mm.no + '</i>' + mdW(x.date) + ' ' + mm.label + '</span>';
      }).join(' ');
      const notesTxt = [r.month_memo, r.master_notes].filter(Boolean).join(' ／ ');
      return `<tr class="${hasMiss ? 'flag' : ''}">
        <td class="l"><span class="pr-nm">${esc(r.display_name)}</span>${!r.in_service ? '<span class="pr-sub">対象外（在籍期間外）</span>' : ''}</td>
        <td class="l"><span class="pr-kubun ${pm.cls}">${pm.label}</span>${subKubun ? '<span class="pr-sub">' + subKubun + '</span>' : ''}</td>
        <td class="num">${dayTxt}</td>
        <td class="num">${timeHtml}</td>
        <td>${formatRateHtml(r)}</td>
        <td class="num" style="font-weight:700">${comma(r.base_estimate)}${baseSub}</td>
        <td class="num">${r.transport_mode === 'none' && r.transport_estimate === 0 ? '<span class="pr-mute">なし</span>' : comma(r.transport_estimate) + trSub}</td>
        <td class="num">${r.other_allowance ? comma(r.other_allowance) : '<span class="pr-mute">0</span>'}</td>
        <td class="num ${r.total_deduction ? 'pr-ded' : 'pr-mute'}">${r.total_deduction ? comma(r.total_deduction) + dedSub : '0'}</td>
        <td class="l pr-memo">${missBadges ? missBadges + '<br>' : ''}${esc(notesTxt)} <button class="pr-btn sm" style="margin-top:4px!important" onclick="window._prEditOv('${esc(r.staff_key)}')">月次調整</button></td>
      </tr>`;
    }).join('');

    const mCards = d.rows.map(r => {
      const pm = PAY_META[r.pay_type] || { label: r.pay_type, cls: 'k-zero' };
      const hasMiss = (r.misses || []).length > 0;
      const missBadges = (r.misses || []).map(x => {
        const mm = MISS_META[x.kind] || MISS_META.in_only;
        return '<span class="pr-bd ' + mm.cls + '"><i>' + mm.no + '</i>' + mdW(x.date) + ' ' + mm.label + '</span>';
      }).join(' ');
      const notesTxt = [r.month_memo, r.master_notes].filter(Boolean).join(' ／ ');
      return `<div class="pr-card ${hasMiss ? 'flag' : ''}">
        <div class="ch"><div><span class="pr-nm">${esc(r.display_name)}</span><br><span class="pr-kubun ${pm.cls}">${pm.label}</span></div>
          <div class="pay"><small>支給額目安</small><b class="num">${comma(r.base_estimate)}</b></div></div>
        <dl>
          <div><dt>出勤日数</dt><dd class="num">${(!r.in_service || (r.ignore_punches && r.lunch_deduct_mode !== 'chamu_shift')) ? '—' : r.work_days + '日'}</dd></div>
          <div><dt>勤務時間</dt><dd class="num">${r.pay_type === 'hourly' || r.pay_type === 'hourly_band' ? hm(r.total_minutes) : '—'}</dd></div>
          <div><dt>単価</dt><dd>${formatRateText(r)}</dd></div>
          <div><dt>交通費</dt><dd class="num">${comma(r.transport_estimate)}</dd></div>
          <div><dt>その他手当</dt><dd class="num">${comma(r.other_allowance)}</dd></div>
          <div><dt>控除</dt><dd class="num ${r.total_deduction ? 'pr-ded' : ''}">${comma(r.total_deduction)}</dd></div>
        </dl>
        <div class="cm">${missBadges ? missBadges + '<br>' : ''}${esc(notesTxt || '備考なし')}
          <div style="margin-top:6px"><button class="pr-btn sm" onclick="window._prEditOv('${esc(r.staff_key)}')">月次調整</button></div>
        </div>
      </div>`;
    }).join('');

    const listSec = `<section class="pr-panel">
      <div class="pr-sh"><h2>フリーウェイ転記用　給与入力一覧</h2><div class="note">列の並びはフリーウェイの入力順です　｜　集計 ${esc(d.generated_at || '')}</div></div>
      <div class="pr-rules"><span>時給は1日ごとに15分単位で切り捨て</span><span>休憩は引かない</span><span>祝日も勤務日</span><span>単価は前月踏襲</span><span>社保・雇保・源泉・住民税はフリーウェイで計算</span></div>
      ${ovRow ? renderOverrideForm(ovRow) : ''}
      <table class="pr-tbl pc">
        <thead><tr>
          <th class="l">氏名</th><th class="l">給与区分</th><th>出勤日数</th><th>勤務時間<small>15分切捨・休憩控除なし</small></th><th>単価<small>前月踏襲</small></th><th>支給額目安</th><th>交通費</th><th>その他手当</th><th>昼食代等控除</th><th class="l">打刻漏れ・備考</th>
        </tr></thead>
        <tbody>${pcRows}</tbody>
        <tfoot><tr><td class="l" colspan="2">合計　${k.staff_count || 0}人</td><td></td><td></td><td></td><td class="num">${comma(k.sum_base)}</td><td class="num">${comma(k.sum_transport)}</td><td class="num">${comma(k.sum_other_allowance)}</td><td class="num pr-ded">${comma(k.sum_deduction)}</td><td class="l">差引の支給目安 <b class="num">¥${comma(k.sum_net)}</b></td></tr></tfoot>
      </table>
      <div class="pr-cards">
        ${mCards}
        <div class="pr-tot">
          <div>支給額目安<b class="num">${comma(k.sum_base)}</b></div>
          <div>交通費<b class="num">${comma(k.sum_transport)}</b></div>
          <div>その他手当<b class="num">${comma(k.sum_other_allowance)}</b></div>
          <div>控除<b class="num pr-ded">${comma(k.sum_deduction)}</b></div>
          <div class="big">差引の支給目安<b class="num">¥${comma(k.sum_net)}</b></div>
        </div>
      </div>
    </section>`;

    const rates = d.rates || [];
    const hist = d.history || [];
    const masterSec = `<section class="pr-panel">
      <div class="pr-sh">
        <h2>確定単価マスタ</h2>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <span class="note">🔒 前月踏襲が原則。変更は理由を入れて履歴を残します</span>
          <button class="pr-btn sm pri" onclick="window._prEditRate('new')">＋ 職員を追加</button>
        </div>
      </div>
      ${ST.editRateId != null ? renderRateForm() : ''}
      <div class="pr-mgrid">
        <div class="left">
          <table class="pr-tbl">
            <thead><tr><th class="l">氏名</th><th class="l">区分</th><th>確定単価</th><th class="l">交通費・控除</th><th class="l">状態・備考</th><th></th></tr></thead>
            <tbody>${rates.map(r => {
              const pm = PAY_META[r.pay_type] || { label: r.pay_type };
              const tr = r.transport_mode === 'per_day' ? '交通 ' + comma(r.transport_unit) + '/日' : r.transport_mode === 'actual' ? '交通 実費' : '交通なし';
              const lu = r.lunch_deduct_mode === 'chamu_shift' ? '・昼食 ' + comma(r.lunch_unit) + '×茶夢' : '';
              const needsChk = (r.notes || '').includes('要確認');
              const stHtml = !r.active ? '<span class="pr-st" style="background:#eee;color:#666">無効</span> ' : needsChk ? '<span class="pr-st wait">要確認</span> ' : '<span class="pr-st ok">確定</span> ';
              return '<tr>'
                + '<td class="l"><span class="pr-nm">' + esc(r.display_name) + '</span></td>'
                + '<td class="l">' + pm.label + '</td>'
                + '<td class="num">' + formatRateText(r) + '</td>'
                + '<td class="l" style="font-size:12px">' + tr + lu + '</td>'
                + '<td class="l" style="font-size:12px">' + stHtml + esc(r.notes || '') + '</td>'
                + '<td><button class="pr-btn sm" onclick="window._prEditRate(' + r.id + ')">変更</button></td>'
                + '</tr>';
            }).join('')}</tbody>
          </table>
        </div>
        <div class="pr-hist">
          <h3>変更の履歴（直近30件）</h3>
          <ol>${hist.length ? hist.map(h => {
            const dt = (h.changed_at || '').slice(0, 16).replace('T', ' ');
            const act = h.action === 'create' ? '登録' : h.action === 'deactivate' ? '無効化' : '変更';
            return '<li><time>' + esc(dt) + '　' + esc(h.changed_by_name || '') + '</time><b>' + esc(h.display_name) + '</b>（' + act + '）<br>' + esc(h.reason) + '</li>';
          }).join('') : '<li>履歴はまだありません</li>'}</ol>
        </div>
      </div>
    </section>`;

    $('view').innerHTML = `<div class="pr-wrap">
      <button class="back" onclick="location.hash='#soumu'">← 総務へ</button>
      <div class="pr-title-row">
        <h1 class="pr-title"><span class="pr-seal">下<br>調</span><span>給与下準備<small>給与入力一覧と打刻漏れの集計。フリーウェイへの入力はこの表を見て行います</small></span></h1>
        <div class="pr-period">
          <span class="pr-corp">星心会</span>
          <select aria-label="対象月" onchange="window._prChangeMonth(this.value)">${opts}</select>
          <div class="pr-arrow"><span>締め <b>${d.month}/1〜${d.month}/${+d.period_end.slice(8)}</b></span><span>→</span>${payBadge}</div>
        </div>
      </div>
      ${msgHtml}
      <section class="pr-kpis">
        <div class="pr-kpi"><div class="k">対象人数</div><div class="v num">${k.staff_count || 0}<small>人</small></div><div class="s">定額${k.cnt_fixed || 0}・時給${k.cnt_hourly || 0}・役員${k.cnt_exec || 0}・無給${k.cnt_unpaid || 0}</div></div>
        <div class="pr-kpi ${k.miss_count ? 'warn' : ''}"><div class="k">打刻漏れ</div><div class="v num">${k.miss_count || 0}<small>件</small></div><div class="s">${k.miss_count ? k.miss_staff_count + '人分・確認してください' : '漏れなし'}</div></div>
        <div class="pr-kpi gold"><div class="k">支給目安の合計</div><div class="v num">¥${comma(k.sum_net)}</div><div class="s">基本給＋交通費＋手当−控除（社保等は含まず）</div></div>
        <div class="pr-kpi"><div class="k">控除の合計</div><div class="v num">¥${comma(k.sum_deduction)}</div><div class="s">昼食代（茶夢配置表）ほか</div></div>
        <div class="pr-kpi-act">
          <button class="pr-btn pri" onclick="window._prCsv()">⬇ CSVダウンロード</button>
          <button class="pr-btn" onclick="window.print()">🖨 印刷</button>
        </div>
      </section>
      <nav class="pr-tabs">
        <button class="pr-tab ${ST.tab === 'list' ? 'on' : ''}" onclick="window._prTab('list')">給与入力一覧</button>
        <button class="pr-tab ${ST.tab === 'master' ? 'on' : ''}" onclick="window._prTab('master')">確定単価マスタ<span class="n">前月踏襲・履歴つき</span></button>
      </nav>
      ${ST.tab === 'list' ? missHtml + listSec + masterSec : masterSec}
    </div>`;
  }

  window._prChangeMonth = function (val) {
    const [y, m] = String(val).split('-').map(Number);
    ST.year = y; ST.month = m; ST.editOverrideKey = null; ST.msg = '';
    loadSummary();
  };
  window._prTab = function (t) { ST.tab = t; draw(); };
  window._prCsv = downloadCsv;
  window._prToggleMiss = function (mk, checked) { ST.checkedMiss[mk] = !!checked; draw(); };
  window._prSendMisses = async function () {
    if (!ST.data || ST.busy) return;
    const targets = (ST.data.misses || []).filter(x => ST.checkedMiss[missKey(x)] && x.user_id && !x.todo_status);
    if (!targets.length) return;
    const preview = targets.map(x => '・' + x.staff_name + '（' + mdW(x.date) + ' ' + x.label + '）').join('\n');
    if (!confirm('次の' + targets.length + '件を、それぞれの「私への依頼」へ送りますか？\n\n' + preview)) return;
    if (typeof DEMO !== 'undefined' && DEMO) { ST.msg = '見本モードのため送信は行いません。'; ST.msgKind = 'ok'; draw(); return; }
    ST.busy = true; draw();
    try {
      const res = await rpc('payroll_send_miss_todos', { p_year: ST.year, p_month: ST.month, p_items: targets });
      ST.msg = '「私への依頼」へ ' + (res.inserted || 0) + '件 送付しました' + (res.skipped ? '（重複スキップ ' + res.skipped + '件）' : '') + '。';
      ST.msgKind = 'ok';
      ST.busy = false;
      await loadSummary();
    } catch (e) {
      ST.busy = false; ST.msg = e.message || '送付に失敗しました'; ST.msgKind = 'err'; draw();
    }
  };
  window._prEditOv = function (key) { ST.editOverrideKey = key; ST.msg = ''; draw(); const el = document.getElementById('pr_ov_form'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };
  window._prCancelOv = function () { ST.editOverrideKey = null; draw(); };
  window._prSaveOv = async function (key) {
    const numOrNull = id => { const v = $(id).value.trim(); return v === '' ? null : Math.max(0, Math.trunc(Number(v) || 0)); };
    const payload = {
      p_year_month: ST.data.year_month,
      p_staff_key: key,
      p_transport_actual: numOrNull('pr_ov_tr'),
      p_other_allowance: numOrNull('pr_ov_al') || 0,
      p_prorate_override: numOrNull('pr_ov_pr'),
      p_other_deduction: numOrNull('pr_ov_de') || 0,
      p_memo: $('pr_ov_memo').value.trim(),
    };
    if (typeof DEMO !== 'undefined' && DEMO) { ST.editOverrideKey = null; ST.msg = '見本モードのため保存は行いません。'; ST.msgKind = 'ok'; draw(); return; }
    try {
      await rpc('payroll_save_override', payload);
      ST.editOverrideKey = null;
      ST.msg = '月次調整を保存しました（単価マスタ本体は変わっていません）。';
      ST.msgKind = 'ok';
      await loadSummary();
    } catch (e) {
      ST.msg = e.message || '保存に失敗しました'; ST.msgKind = 'err'; draw();
    }
  };
  window._prEditRate = function (id) { ST.editRateId = id; ST.msg = ''; draw(); const el = document.getElementById('pr_rate_form'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };
  window._prCancelRate = function () { ST.editRateId = null; draw(); };
  window._prSaveRate = async function (id) {
    const reason = $('pr_r_reason').value.trim();
    if (!reason) { alert('変更理由を入力してください（変更履歴に記録されます）。'); return; }
    const name = $('pr_r_name').value.trim();
    if (!name) { alert('表示氏名を入力してください。'); return; }
    let bandRules = null;
    const bTxt = $('pr_r_band').value.trim();
    if (bTxt) {
      try { bandRules = JSON.parse(bTxt); if (!Array.isArray(bandRules)) throw new Error(); }
      catch (e) { alert('時間帯別ルールのJSON形式が正しくありません。'); return; }
    }
    if (!confirm(name + ' の確定単価マスタを保存し、変更履歴に記録しますか？\n理由：' + reason)) return;
    const data = {
      display_name: name,
      pay_type: $('pr_r_type').value,
      base_amount: Math.max(0, Math.trunc(Number($('pr_r_base').value) || 0)),
      band_rules: bandRules,
      transport_mode: $('pr_r_tm').value,
      transport_unit: Math.max(0, Math.trunc(Number($('pr_r_tu').value) || 0)),
      lunch_deduct_mode: $('pr_r_lm').value,
      lunch_unit: Math.max(0, Math.trunc(Number($('pr_r_lu').value) || 300)),
      ignore_punches: $('pr_r_ig').value === 'true',
      hire_date: $('pr_r_hire').value || null,
      retire_date: $('pr_r_ret').value || null,
      active: $('pr_r_act').value === 'true',
      notes: $('pr_r_notes').value.trim(),
    };
    if (id == null) {
      const sk = $('pr_r_key').value.trim();
      if (!sk) { alert('職員キーを入力してください。'); return; }
      data.staff_key = sk;
    }
    if (typeof DEMO !== 'undefined' && DEMO) { ST.editRateId = null; ST.msg = '見本モードのため保存は行いません。'; ST.msgKind = 'ok'; draw(); return; }
    try {
      await rpc('payroll_save_rate', { p_id: id, p_data: data, p_reason: reason });
      ST.editRateId = null;
      ST.msg = name + ' の確定単価を保存し、変更履歴に記録しました。';
      ST.msgKind = 'ok';
      await loadSummary();
    } catch (e) {
      ST.msg = e.message || '保存に失敗しました'; ST.msgKind = 'err'; draw();
    }
  };

  window.renderPayroll = async function () {
    if (!ST.year || !ST.month) {
      const d = defaultYM();
      ST.year = d.y; ST.month = d.m;
    }
    ST.msg = '';
    await loadSummary();
  };
})();
