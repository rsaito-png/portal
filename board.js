// 総務・経理「見るだけボード」（#board）
// 権限の本体は supabase/soumu_keiri_board.sql の board_can()（会長と事務のみ）。
// ※公開リポジトリのため、実在の職員名・実金額・口座情報などは一切書かないこと。
(function () {
  const ST = {
    month: '',
    filter: 'all',
    expanded: {},
    data: null,
    loading: false,
    busyId: null,
    err: '',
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
  function yen(n) {
    const v = Math.trunc(Number(n) || 0);
    return (v < 0 ? '▲¥' : '¥') + comma(Math.abs(v));
  }
  function yenSigned(n) {
    const v = Math.trunc(Number(n) || 0);
    if (v > 0) return '＋¥' + comma(v);
    if (v < 0) return '▲¥' + comma(Math.abs(v));
    return '¥0';
  }
  function fmtJst(iso, withTime) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    const p = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Tokyo',
      month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(d);
    const g = t => (p.find(x => x.type === t) || {}).value || '';
    return withTime ? (g('month') + '/' + g('day') + ' ' + g('hour') + ':' + g('minute')) : (g('month') + '/' + g('day'));
  }
  function mdW(iso) {
    if (!iso || iso.length < 10) return { md: '—', w: '' };
    const d = new Date(iso.slice(0, 10) + 'T00:00:00+09:00');
    return { md: (+iso.slice(5, 7)) + '/' + (+iso.slice(8, 10)), w: '日月火水木金土'[d.getDay()] || '' };
  }
  function staleInfo(iso) {
    if (!iso) return { stale: true, label: '未同期' };
    const ms = Date.now() - new Date(iso).getTime();
    const hrs = ms / 3600000;
    if (hrs > 24) {
      const days = Math.max(1, Math.floor(hrs / 24));
      return { stale: true, label: '同期が古い（' + days + '日前）' };
    }
    return { stale: false, label: '最新' };
  }

  function rpc(name, body) {
    return sb('rpc/' + name, { method: 'POST', body: JSON.stringify(body || {}) });
  }

  function demoData() {
    return {
      today: '2026-12-29',
      fy: 2026,
      keiri: {
        month_key: '2027-01',
        months: ['2027-01'],
        bank_balance: 1840000,
        unpaid_total: 1985000,
        balance_diff: -145000,
        snapshot: {
          synced_at: '2026-12-28T23:15:00Z',
          bank_name: '見本銀行（法人）',
          bank_balance: 1840000,
          bank_synced_at: '2026-12-28T23:15:00Z',
          jcb_amount: 580000,
          jcb_source: '請求確定メール取込済',
          jcb_due_date: '2027-01-12',
          monthly_pl: [
            { month: '2026-10', label: '10月', sales: 2480000, expense: 2110000, net: 370000 },
            { month: '2026-11', label: '11月', sales: 2520000, expense: 2360000, net: 160000 },
            { month: '2026-12', label: '12月', sales: 2390000, expense: 2640000, net: -250000 },
          ],
          unprocessed_count: 3,
          unprocessed_items: [
            { date: '2026-12-24', description: '見本商店 備品', amount: 18400, entry_side: 'expense' },
            { date: '2026-12-26', description: '見本交通 立替', amount: 6200, entry_side: 'expense' },
            { date: '2026-12-28', description: '見本サービス 用途不明', amount: 9800, entry_side: 'expense' },
          ],
        },
        payments: [
          { id: 1, item_key: 'resident_tax', label: '住民税（特別徴収）', amount: 32000, due_date: '2027-01-12', due_note: '本来 1/10(日)・1/11(祝) → 1/12(火)', source_note: '前月分確定額', paid: false },
          { id: 2, item_key: 'withholding_tax', label: '源泉所得税', amount: 128000, due_date: '2027-01-12', due_note: '12月支払分の天引き', source_note: '', paid: false },
          { id: 3, item_key: 'jcb_card', label: 'JCBカード引落', amount: 580000, due_date: '2027-01-12', due_note: 'ドコモSMTBから', source_note: '請求確定メール取込済', paid: false },
        ],
      },
      soumu: {
        total_people: 3,
        counts: { sign: 1, me: 1, onboard: 1, training: 2, overdue: 1 },
        items: [
          { user_id: 'd1', name: '見本 太郎', office: 'レオ', hire_date: '2026-12-16', need_sign: false, need_me: true, need_onboard: true, need_training: false, is_overdue: true, badges: [{ cat: 'onboard', kind: 'over', text: '健保・厚年 資格取得届（期限 12/21 超過）' }, { cat: 'me', kind: 'red', text: '給与口座・マイナンバー 未登録' }], link_hash: '#me', link_label: '入社手続き' },
          { user_id: 'd2', name: '見本 花子', office: '金斗雲', hire_date: null, need_sign: true, need_me: false, need_onboard: false, need_training: true, is_overdue: false, badges: [{ cat: 'sign', kind: 'red', text: '契約書署名 未完了' }, { cat: 'training', kind: 'pur', text: '法定研修（虐待防止研修）未受講' }], link_hash: '#clerk/docs', link_label: '書類管理' },
          { user_id: 'd3', name: '見本 美咲', office: '茶夢', hire_date: null, need_sign: false, need_me: false, need_onboard: false, need_training: true, is_overdue: false, badges: [{ cat: 'training', kind: 'pur', text: '法定研修（BCP研修）未受講' }], link_hash: '#training', link_label: '法定研修' },
        ],
      },
    };
  }

  function injectCss() {
    if (document.getElementById('board_css')) return;
    const st = document.createElement('style');
    st.id = 'board_css';
    st.textContent = `
.bd-wrap{--ink:#21302a;--sub:#4f6157;--g:#2f7350;--g2:#245c40;--card:#fffefa;--line:#e2d9c4;--red:#c4452c;--night:#2c3a6b;--gold:#e9b949;--disp:"Kaisei Opti","Noto Serif CJK JP",serif;--shadow:0 10px 22px -16px rgba(33,48,42,.45),0 0 0 1px rgba(33,48,42,.05);color:var(--ink);max-width:1216px;margin:0 auto;line-height:1.5}
.bd-wrap .num{font-variant-numeric:tabular-nums}
.bd-wrap .nw{white-space:nowrap}
.bd-title-row{display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap;margin:12px 0}
.bd-title{font-family:var(--disp);font-size:28px;margin:0;display:flex;align-items:center;gap:12px;letter-spacing:.04em}
.bd-seal{flex:none;width:44px;height:44px;border-radius:9px;background:var(--red);color:#fff6e4;display:grid;place-items:center;font-family:var(--disp);font-size:14px;line-height:1.05;letter-spacing:.05em;transform:rotate(-4deg);box-shadow:inset 0 0 0 2px rgba(255,246,228,.55),0 2px 0 rgba(0,0,0,.08);text-align:center}
.bd-title small{display:block;font-family:inherit;font-weight:500;font-size:13px;color:var(--sub);letter-spacing:0;margin-top:2px}
.bd-sync{display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:8px 12px;box-shadow:var(--shadow);font-size:13px}
.bd-sync .t{font-weight:700}
.bd-fresh{display:inline-flex;align-items:center;gap:5px;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:700;border:1.5px solid #9cc4a8;background:#e6f0e9;color:var(--g2)}
.bd-fresh::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--g)}
.bd-stale{display:inline-flex;align-items:center;gap:4px;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:700;border:1.5px solid #e6c06a;background:#fff3d6;color:#7a4a08}
.bd-sync .hint{font-size:11.5px;color:var(--sub);width:100%}
.bd-reload{width:auto!important;min-height:0!important;margin:0!important;padding:3px 10px!important;font-size:12px!important;font-weight:700;border-radius:999px!important;border:1.5px solid var(--line)!important;background:#fff!important;color:var(--ink)!important;cursor:pointer}

.bd-jump{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:18px}
.bd-jb{display:flex;align-items:center;gap:12px;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:10px 14px;box-shadow:var(--shadow);text-decoration:none;color:var(--ink);min-width:0;cursor:pointer}
.bd-jb .ji{flex:none;width:40px;height:40px;border-radius:12px;display:grid;place-items:center;font-family:var(--disp);font-size:15px;color:#fff6e4}
.bd-jb.k .ji{background:var(--night)}
.bd-jb.s .ji{background:var(--g)}
.bd-jb .jt{font-family:var(--disp);font-size:17px;white-space:nowrap}
.bd-jb .jt small{display:block;font-family:inherit;font-size:11px;color:var(--sub);font-weight:500}
.bd-jb .badges{display:flex;gap:6px;flex-wrap:wrap;margin-left:auto;justify-content:flex-end}
.bd-jb .go{color:var(--sub);font-size:18px;flex:none}

.bd-bd{display:inline-flex;align-items:center;gap:4px;border-radius:999px;padding:2px 9px;font-size:12px;font-weight:700;white-space:nowrap;border:1.5px solid}
.bd-red{color:#9c3420;background:#fdecea;border-color:#e7a596}
.bd-amb{color:#7a4a08;background:#fff3d6;border-color:#e6c06a}
.bd-navy{color:#2c3a6b;background:#e9ecf8;border-color:#a9b3dc}
.bd-pur{color:#5b3a86;background:#f1eaf8;border-color:#c3aede}
.bd-grn{color:var(--g2);background:#e6f0e9;border-color:#9cc4a8}
.bd-over{background:var(--red);border-color:#9c3420;color:#fff}

.bd-panel{background:var(--card);border:1px solid var(--line);border-radius:20px;box-shadow:var(--shadow);overflow:hidden}
.bd-sec-h{display:flex;align-items:center;gap:10px;margin:0 0 10px 4px;flex-wrap:wrap}
.bd-sec-h .mk{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;color:#fff6e4;font-family:var(--disp);font-size:13px}
.bd-sec-h.k .mk{background:var(--night)}
.bd-sec-h.s .mk{background:var(--g)}
.bd-sec-h h2{font-family:var(--disp);font-size:22px;margin:0;letter-spacing:.04em}
.bd-sec-h .ro{font-size:12px;font-weight:700;color:var(--sub);background:#f3efe3;border:1px solid var(--line);border-radius:999px;padding:2px 10px}
.bd-sec-h .rt{margin-left:auto;font-size:12px;color:var(--sub)}

.bd-kgrid{display:grid;grid-template-columns:1.2fr 1fr;gap:14px;margin-bottom:14px}
.bd-bal{border-color:#ecc9bf}
.bd-bal.ok{border-color:#b8d4c1}
.bd-bal .bh{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 18px;background:linear-gradient(90deg,#fbe9e3,#fff6ef);border-bottom:1px solid #ecc9bf;flex-wrap:wrap}
.bd-bal.ok .bh{background:linear-gradient(90deg,#e7f3eb,#f6faf6);border-bottom-color:#c6decb}
.bd-bal .bh h3,.bd-ph h3{font-family:var(--disp);font-size:18px;margin:0;letter-spacing:.03em}
.bd-bal .bh .as,.bd-ph .note{font-size:12px;color:var(--sub)}
.bd-bal .bb{display:grid;grid-template-columns:1fr 1fr;gap:0;padding:14px 18px 6px}
.bd-bal .col{padding:0 14px 0 0}
.bd-bal .col + .col{padding:0 0 0 16px;border-left:1px dashed #d8ccb2}
.bd-bal .lab{font-size:12.5px;color:var(--sub);font-weight:700}
.bd-bal .big{font-family:var(--disp);font-size:32px;line-height:1.25;letter-spacing:.01em}
.bd-bal .acct{font-size:11.5px;color:var(--sub);margin-top:2px}
.bd-brk{list-style:none;margin:6px 0 0;padding:0;font-size:12.5px}
.bd-brk li{display:flex;justify-content:space-between;gap:8px;border-bottom:1px dotted #e2d9c4;padding:2px 0}
.bd-verdict{margin:10px 18px 14px;border-radius:14px;padding:10px 14px;display:flex;align-items:center;gap:12px;border:2px solid}
.bd-verdict.ng{background:#fdecea;border-color:var(--red)}
.bd-verdict.ok{background:#e6f0e9;border-color:var(--g)}
.bd-verdict .vi{flex:none;width:38px;height:38px;border-radius:50%;color:#fff;display:grid;place-items:center;font-family:var(--disp);font-size:19px}
.bd-verdict.ng .vi{background:var(--red)}
.bd-verdict.ok .vi{background:var(--g)}
.bd-verdict .vt{font-family:var(--disp);font-size:25px;line-height:1.2}
.bd-verdict.ng .vt{color:var(--red)}
.bd-verdict.ok .vt{color:var(--g2)}
.bd-verdict .vt small{font-family:inherit;font-size:13px;font-weight:700;margin-left:6px}
.bd-verdict .vs{font-size:12.5px;font-weight:700}
.bd-verdict.ng .vs{color:#9c3420}
.bd-verdict.ok .vs{color:var(--g2)}

.bd-ph{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 18px;border-bottom:1px solid var(--line);flex-wrap:wrap}
.bd-due{list-style:none;margin:0;padding:6px 18px 4px}
.bd-due li{display:grid;grid-template-columns:64px 1fr auto;gap:10px;align-items:center;padding:10px 0;border-bottom:1px solid #ece3d0}
.bd-due li:last-child{border-bottom:0}
.bd-due li.paid{opacity:.72}
.bd-dd{text-align:center;border-radius:10px;background:#f3efe3;border:1px solid var(--line);padding:3px 0 2px;line-height:1.15}
.bd-dd b{display:block;font-family:var(--disp);font-size:17px}
.bd-dd small{font-size:10.5px;color:var(--sub)}
.bd-due .nm{font-weight:700;font-size:14.5px}
.bd-due .nm small{display:block;font-weight:500;font-size:11.5px;color:var(--sub)}
.bd-due .amt{font-family:var(--disp);font-size:19px;text-align:right;white-space:nowrap}
.bd-due .act{grid-column:2/4;display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:-2px}
.bd-tgl{width:auto!important;min-height:0!important;margin:0!important;font-size:12.5px!important;font-weight:700!important;border-radius:999px!important;padding:5px 13px!important;border:1.5px solid var(--g)!important;background:#fff!important;color:var(--g2)!important;white-space:nowrap;cursor:pointer}
.bd-tgl.done{border-color:var(--line)!important;background:#f3efe3!important;color:var(--sub)!important}
.bd-due-note{padding:8px 18px 12px;font-size:11.5px;color:var(--sub);border-top:1px dashed var(--line);background:#fdfaf2}

.bd-kgrid2{display:grid;grid-template-columns:1.2fr 1fr;gap:14px}
.bd-chart{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding:18px 18px 6px;align-items:end}
.bd-mon{display:flex;flex-direction:column;align-items:center;gap:4px}
.bd-bars{display:flex;align-items:flex-end;gap:6px;height:110px}
.bd-bar{width:26px;min-height:4px;border-radius:6px 6px 0 0;position:relative}
.bd-bar.sales{background:#7fae90}
.bd-bar.exp{background:#e2b27a}
.bd-bar span{position:absolute;top:-17px;left:50%;transform:translateX(-50%);font-size:10.5px;color:var(--sub);white-space:nowrap}
.bd-mon .ml{font-weight:700;font-size:13px}
.bd-mon .net{font-size:12px;font-weight:700}
.bd-mon .net.neg{color:var(--red)}
.bd-mon .net.pos{color:var(--g2)}
.bd-lg{display:flex;gap:14px;justify-content:center;font-size:11.5px;color:var(--sub);padding:2px 0 8px}
.bd-lg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:4px;vertical-align:-1px}
.bd-ftbl{width:100%;border-collapse:collapse;font-size:12.5px;margin:0}
.bd-ftbl th{background:#f3efe3;color:var(--sub);font-size:11.5px;padding:5px 10px;text-align:right;border-top:1px solid var(--line);border-bottom:1px solid #d8ccb2}
.bd-ftbl td{padding:5px 10px;text-align:right;border-bottom:1px solid #ece3d0}
.bd-ftbl th:first-child,.bd-ftbl td:first-child{text-align:left;font-weight:700}
.bd-exc{padding:14px 18px;display:flex;flex-direction:column;gap:10px}
.bd-exc .row{display:flex;align-items:center;gap:12px;border:1px solid #ecc9bf;background:#fdf1ee;border-radius:14px;padding:10px 14px}
.bd-exc .row.zero{border-color:#9cc4a8;background:#e6f0e9}
.bd-exc .n{font-family:var(--disp);font-size:30px;color:var(--red);line-height:1}
.bd-exc .row.zero .n{color:var(--g2)}
.bd-exc .tx{font-weight:700;font-size:14.5px}
.bd-exc .tx small{display:block;font-weight:500;font-size:11.5px;color:var(--sub)}
.bd-exc ul{margin:0;padding:0;list-style:none;font-size:12.5px}
.bd-exc li{display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px dotted #e2d9c4}
.bd-exc li span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

.bd-soumu{margin-top:22px}
.bd-sumb{display:flex;gap:8px;flex-wrap:wrap;padding:12px 18px 4px}
.bd-sb{flex:1 1 0;min-width:150px;display:flex;align-items:center;justify-content:space-between;gap:8px;border:1px solid var(--line);border-radius:14px;background:#fff;padding:8px 12px;font-size:13px;font-weight:700}
.bd-sb b{font-family:var(--disp);font-size:22px;color:var(--red);white-space:nowrap}
.bd-sb b.z{color:var(--g2)}
.bd-sb b small{font-family:inherit;font-size:12px;margin-left:2px}
.bd-chips{display:flex;gap:6px;flex-wrap:wrap;padding:10px 18px 8px}
.bd-chip{width:auto!important;min-height:0!important;margin:0!important;font-size:12.5px!important;font-weight:700!important;border-radius:999px!important;padding:5px 13px!important;border:1.5px solid #c9bda3!important;background:#fffaf0!important;color:var(--ink)!important;cursor:pointer}
.bd-chip.on{background:var(--red)!important;border-color:#9c3420!important;color:#fff!important}
.bd-chip.on::before{content:"✔ "}
table.bd-pp{width:100%;border-collapse:separate;border-spacing:0;font-size:13.5px}
.bd-pp thead th{background:#f3efe3;color:var(--sub);font-size:12px;font-weight:700;text-align:left;padding:8px 12px;border-top:1px solid var(--line);border-bottom:2px solid #d8ccb2}
.bd-pp td{padding:11px 12px;border-bottom:1px solid #ece3d0;vertical-align:top}
.bd-pp tr:nth-child(even) td{background:#fdfaf2}
.bd-pp tr.over td:first-child{box-shadow:inset 4px 0 0 var(--red)}
.bd-pp .nm{font-weight:700;font-size:15px;white-space:nowrap}
.bd-pp .sub{display:block;font-size:11.5px;color:var(--sub);margin-top:2px}
.bd-lack{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.bd-lack .bd-bd{font-size:12px;padding:3px 10px;white-space:normal}
.bd-more{width:auto!important;min-height:0!important;margin:0!important;padding:2px 9px!important;font-size:11.5px!important;font-weight:700!important;border-radius:999px!important;border:1.5px dashed #b7a3d0!important;background:#fff!important;color:#5b3a86!important;cursor:pointer}
.bd-pp .lk{font-size:12px;color:#1f5d3f;font-weight:700;white-space:nowrap;text-decoration:none}
.bd-pcards{display:none}
.bd-only{padding:8px 18px 12px;font-size:11.5px;color:var(--sub)}
.bd-empty{padding:24px 18px;text-align:center;color:var(--g2);font-weight:700;font-size:15px}

.bd-tools{margin-top:16px}
.bd-tools .bd-ph h3 small{font-family:inherit;font-weight:500;font-size:12px;color:var(--sub);margin-left:8px}
.bd-tgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;padding:14px 18px}
.bd-tl{display:flex;align-items:center;gap:10px;border:1px solid var(--line);border-radius:16px;background:#fff;padding:10px 12px;text-decoration:none;color:var(--ink);position:relative;overflow:hidden}
.bd-tl::before{content:"";position:absolute;left:0;top:10px;bottom:10px;width:5px;border-radius:0 4px 4px 0;background:var(--g)}
.bd-tl .ic{font-size:22px;margin-left:4px}
.bd-tl b{display:block;font-size:14.5px}
.bd-tl small{display:block;font-size:11px;color:var(--sub);line-height:1.35}
.bd-tl .ar{margin-left:auto;color:var(--sub)}
.bd-brm{display:none}
.bd-err{background:#fdecea;border:1.5px solid #e7a596;color:#9c3420;border-radius:14px;padding:12px 16px;margin:12px 0;font-weight:700}

@media (max-width:720px){
  .bd-title-row{flex-direction:column;align-items:stretch;gap:10px}
  .bd-title{font-size:23px}
  .bd-seal{width:38px;height:38px;font-size:12.5px}
  .bd-jump{grid-template-columns:1fr;gap:8px;margin-bottom:14px}
  .bd-jb{padding:8px 12px;gap:10px}
  .bd-jb .badges{gap:4px}
  .bd-jb .badges .bd-bd{font-size:11px;padding:1px 7px}
  .bd-sec-h h2{font-size:20px}
  .bd-sec-h .rt{display:none}
  .bd-kgrid,.bd-kgrid2{grid-template-columns:1fr;gap:10px;margin-bottom:10px}
  .bd-bal .bh,.bd-ph{padding:10px 12px}
  .bd-bal .bb{grid-template-columns:1fr;padding:10px 12px 4px}
  .bd-bal .col{padding:0}
  .bd-bal .col + .col{padding:8px 0 0;border-left:0;border-top:1px dashed #d8ccb2;margin-top:8px}
  .bd-bal .big{font-size:28px}
  .bd-verdict{margin:8px 12px 12px;padding:9px 11px;gap:10px}
  .bd-verdict .vt{font-size:21px}
  .bd-verdict .vt small{display:block;margin-left:0;font-size:12.5px}
  .bd-due{padding:4px 12px}
  .bd-due li{grid-template-columns:56px 1fr auto;gap:8px}
  .bd-due .amt{font-size:17px}
  .bd-due-note{padding:8px 12px 10px}
  .bd-chart{padding:16px 12px 4px}
  .bd-ftbl th,.bd-ftbl td{padding:5px 8px}
  .bd-exc{padding:12px}
  .bd-sumb{padding:10px 12px 2px;gap:6px}
  .bd-sb{min-width:calc(50% - 3px);flex:1 1 calc(50% - 3px);padding:6px 10px;font-size:12px}
  .bd-brm{display:inline}
  .bd-chips{padding:8px 12px 6px}
  table.bd-pp{display:none}
  .bd-pcards{display:flex;flex-direction:column;gap:10px;padding:8px 10px 4px}
  .bd-pc{border:1px solid var(--line);border-radius:16px;background:#fff;overflow:hidden}
  .bd-pc.over{border-color:#e7a596;box-shadow:inset 4px 0 0 var(--red)}
  .bd-pc .ch{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 12px 8px 14px;background:#fbf7ee;border-bottom:1px solid #ece3d0}
  .bd-pc .ch .nm{font-weight:700;font-size:15.5px}
  .bd-pc .ch .sub{font-size:11.5px;color:var(--sub)}
  .bd-pc .ch .lk{font-size:12px;color:#1f5d3f;font-weight:700;white-space:nowrap;text-decoration:none}
  .bd-pc .bd-lack{padding:9px 12px 10px 14px}
  .bd-only{padding:6px 12px 10px}
  .bd-tgrid{grid-template-columns:1fr 1fr;gap:8px;padding:10px 12px}
  .bd-tl{padding:9px 8px;gap:6px}
  .bd-tl small,.bd-tl .ar{display:none}
  .bd-tl b{font-size:13px}
}
`;
    document.head.appendChild(st);
  }

  function renderBadgesHtml(item) {
    const all = item.badges || [];
    const uid = item.user_id || item.name;
    const isExp = !!ST.expanded[uid];
    const nonTr = all.filter(b => b.cat !== 'training');
    const trs = all.filter(b => b.cat === 'training');
    const shownTr = isExp ? trs : trs.slice(0, 2);
    const hiddenCnt = trs.length - shownTr.length;
    const cls = k => k === 'over' ? 'bd-over' : k === 'soon' ? 'bd-amb' : k === 'pur' ? 'bd-pur' : 'bd-red';
    let h = nonTr.concat(shownTr).map(b => `<span class="bd-bd ${cls(b.kind)}">${esc(b.text)}</span>`).join('');
    if (hiddenCnt > 0) {
      h += `<button type="button" class="bd-more" data-exp="${esc(uid)}">＋他${hiddenCnt}件の研修</button>`;
    } else if (isExp && trs.length > 2) {
      h += `<button type="button" class="bd-more" data-exp="${esc(uid)}">たたむ</button>`;
    }
    return h;
  }

  function filteredSoumu(items) {
    if (ST.filter === 'sign') return items.filter(x => x.need_sign);
    if (ST.filter === 'me') return items.filter(x => x.need_me || x.need_onboard);
    if (ST.filter === 'training') return items.filter(x => x.need_training);
    return items;
  }

  function paint() {
    const v = document.getElementById('view');
    if (!v) return;
    const back = '<button class="back" onclick="location.hash=\'soumu\'">← 総務へ</button>';
    if (ST.loading && !ST.data) {
      v.innerHTML = back + '<div class="bd-wrap"><p style="padding:20px;color:#4f6157">読み込み中…</p></div>';
      return;
    }
    if (ST.err && !ST.data) {
      v.innerHTML = back + '<div class="bd-wrap"><div class="bd-err">' + esc(ST.err) + '</div></div>';
      return;
    }
    const D = ST.data;
    const K = D.keiri || {};
    const S = K.snapshot || {};
    const pays = K.payments || [];
    const unpaidPays = pays.filter(p => !p.paid);
    const diff = Number(K.balance_diff || 0);
    const diffOk = diff >= 0;
    const bankSt = staleInfo(S.bank_synced_at || S.synced_at);
    const pl = Array.isArray(S.monthly_pl) ? S.monthly_pl : [];
    const maxPl = Math.max(1, ...pl.flatMap(m => [Math.abs(Number(m.sales || 0)), Math.abs(Number(m.expense || 0))]));
    const unprocCnt = Number(S.unprocessed_count || 0);
    const unprocItems = Array.isArray(S.unprocessed_items) ? S.unprocessed_items : [];

    const SM = D.soumu || {};
    const cnts = SM.counts || {};
    const allItems = SM.items || [];
    const visItems = filteredSoumu(allItems);
    const meOnboardCnt = allItems.filter(x => x.need_me || x.need_onboard).length;

    const kDiffBadge = diffOk
      ? `<span class="bd-bd bd-grn">10日 余裕 ${esc(yenSigned(diff))}</span>`
      : `<span class="bd-bd bd-red">10日 ${esc(yen(diff))} 不足</span>`;
    const kUnpaidBadge = unpaidPays.length > 0
      ? `<span class="bd-bd bd-amb">未納付 ${unpaidPays.length}件</span>`
      : `<span class="bd-bd bd-grn">納付済</span>`;
    const kExcBadge = unprocCnt > 0
      ? `<span class="bd-bd bd-red">未処理明細 ${unprocCnt}件</span>`
      : `<span class="bd-bd bd-grn">未処理 0件</span>`;

    const sTotalBadge = allItems.length > 0
      ? `<span class="bd-bd bd-red">未完了 ${allItems.length}名</span>`
      : `<span class="bd-bd bd-grn">全員完了</span>`;
    const sOverBadge = (cnts.overdue || 0) > 0
      ? `<span class="bd-bd bd-over">期限超過 ${cnts.overdue}件</span>`
      : '';

    const payRows = pays.map(p => {
      const d = mdW(p.due_date);
      const isJcb = p.item_key === 'jcb_card';
      const needChk = String(p.source_note || '').includes('要確認');
      const stBadge = p.paid
        ? '<span class="bd-bd bd-grn">納付済</span>'
        : isJcb
          ? `<span class="bd-bd bd-navy">${esc(p.source_note || '引落予定')}</span>`
          : (needChk ? '<span class="bd-bd bd-red">要確認</span>' : '') + '<span class="bd-bd bd-amb">未納付</span>';
      const btn = !isJcb
        ? `<button type="button" class="bd-tgl${p.paid ? ' done' : ''}" data-pay-id="${p.id}" data-paid="${p.paid ? '1' : '0'}"${ST.busyId === p.id ? ' disabled' : ''}>${p.paid ? '未納付に戻す' : '納付済にする'}</button>`
        : '';
      const subParts = [p.due_note, !isJcb && p.source_note ? p.source_note : ''].filter(Boolean);
      return `<li class="${p.paid ? 'paid' : ''}">
        <div class="bd-dd"><b class="num">${esc(d.md)}</b><small>（${esc(d.w)}）${isJcb ? '予定' : '期限'}</small></div>
        <div><div class="nm">${esc(p.label)}<small>${esc(subParts.join(' ／ '))}</small></div></div>
        <div class="amt num">${esc(yen(p.amount))}</div>
        <div class="act">${stBadge}${btn}</div>
      </li>`;
    }).join('');

    const chartBars = pl.map(m => {
      const sVal = Number(m.sales || 0), eVal = Number(m.expense || 0), nVal = Number(m.net || 0);
      const sh = Math.max(6, Math.round((Math.abs(sVal) / maxPl) * 90));
      const eh = Math.max(6, Math.round((Math.abs(eVal) / maxPl) * 90));
      const sMan = Math.round(sVal / 10000), eMan = Math.round(eVal / 10000), nMan = Math.round(nVal / 10000);
      const nTxt = nMan > 0 ? ('＋' + comma(nMan)) : nMan < 0 ? ('▲' + comma(Math.abs(nMan))) : '0';
      return `<div class="bd-mon">
        <div class="bd-bars">
          <div class="bd-bar sales" style="height:${sh}px"><span>${comma(sMan)}</span></div>
          <div class="bd-bar exp" style="height:${eh}px"><span>${comma(eMan)}</span></div>
        </div>
        <div class="ml">${esc(m.label || m.month)}</div>
        <div class="net ${nVal >= 0 ? 'pos' : 'neg'}">差引 ${nTxt}</div>
      </div>`;
    }).join('');

    const plTableRows = pl.map(m => {
      const nVal = Number(m.net || 0);
      const col = nVal >= 0 ? '#245c40' : '#c4452c';
      return `<tr><td>${esc(m.label || m.month)}</td><td>${esc(yen(m.sales))}</td><td>${esc(yen(m.expense))}</td><td style="color:${col};font-weight:700">${esc(yenSigned(nVal))}</td></tr>`;
    }).join('');

    const excList = unprocItems.length
      ? '<ul class="num">' + unprocItems.map(x => `<li><span>${esc(fmtJst(x.date, false))}　${esc(x.description)}</span><b>${esc(yen(x.amount))}</b></li>`).join('') + '</ul>'
      : '';

    const soumuTableRows = visItems.map(it => {
      const sub = [it.office, it.hire_date ? (fmtJst(it.hire_date, false) + ' 入社') : ''].filter(Boolean).join(' ／ ');
      return `<tr class="${it.is_overdue ? 'over' : ''}">
        <td><span class="nm">${esc(it.name)}</span><span class="sub">${esc(sub)}</span></td>
        <td><div class="bd-lack">${renderBadgesHtml(it)}</div></td>
        <td><a class="lk" href="${esc(it.link_hash || '#soumu')}">${esc(it.link_label || '確認')} ›</a></td>
      </tr>`;
    }).join('');

    const soumuCards = visItems.map(it => {
      const sub = [it.office, it.hire_date ? (fmtJst(it.hire_date, false) + ' 入社') : ''].filter(Boolean).join(' ／ ');
      return `<div class="bd-pc${it.is_overdue ? ' over' : ''}">
        <div class="ch"><div><span class="nm">${esc(it.name)}</span> <span class="sub">${esc(sub)}</span></div><a class="lk" href="${esc(it.link_hash || '#soumu')}">${esc(it.link_label || '確認')} ›</a></div>
        <div class="bd-lack">${renderBadgesHtml(it)}</div>
      </div>`;
    }).join('');

    v.innerHTML = back + `<div class="bd-wrap">
      ${ST.err ? '<div class="bd-err">' + esc(ST.err) + '</div>' : ''}
      <div class="bd-title-row">
        <h1 class="bd-title"><span class="bd-seal">見渡<br>し</span><span>総務・経理ボード<small>見るだけの画面です。数字は Grok Bot が裏で集めて自動で入れます</small></span></h1>
        <div class="bd-sync">
          <span class="t num">freee同期 ${esc(fmtJst(S.synced_at, true))}</span>
          <span class="${bankSt.stale ? 'bd-stale' : 'bd-fresh'}">${bankSt.stale ? '⚠ ' : ''}${esc(bankSt.label)}</span>
          <button type="button" class="bd-reload" id="bd_reload">更新</button>
          <span class="hint">口座残高の最終同期：${esc(fmtJst(S.bank_synced_at, false))}（24時間より古いと黄警告）</span>
        </div>
      </div>

      <nav class="bd-jump">
        <a class="bd-jb k" data-jump="bd_keiri"><span class="ji">経理</span><span class="jt">経理ボード<small>お金と期限</small></span>
          <span class="badges">${kDiffBadge}${kUnpaidBadge}${kExcBadge}</span><span class="go">↓</span></a>
        <a class="bd-jb s" data-jump="bd_soumu"><span class="ji">総務</span><span class="jt">総務ボード<small>未完了の人</small></span>
          <span class="badges">${sTotalBadge}${sOverBadge}</span><span class="go">↓</span></a>
      </nav>

      <section id="bd_keiri">
        <div class="bd-sec-h k"><span class="mk">経理</span><h2>経理ボード</h2><span class="ro">見るだけ</span><span class="rt">対象：${esc(K.month_key || '')}　｜　freee 自動同期</span></div>

        <div class="bd-kgrid">
          <div class="bd-panel bd-bal${diffOk ? ' ok' : ''}">
            <div class="bh"><h3><span class="nw">ドコモSMTB口座残高</span> と <span class="nw">10日の引き落とし</span></h3><span class="as num">残高 ${esc(fmtJst(S.bank_synced_at, false))} 時点</span></div>
            <div class="bb">
              <div class="col">
                <div class="lab">口座残高（ドコモSMTB）</div>
                <div class="big num">${esc(yen(K.bank_balance))}</div>
                <div class="acct">${esc(S.bank_name || 'freee 法人口座')}</div>
              </div>
              <div class="col">
                <div class="lab">未納付の予定合計</div>
                <div class="big num">${esc(yen(K.unpaid_total))}</div>
                <ul class="bd-brk num">
                  ${unpaidPays.length
                    ? unpaidPays.map(p => `<li><span>${esc(p.label)}</span><b>${esc(yen(p.amount))}</b></li>`).join('')
                    : '<li><span>未納付の予定なし</span><b>¥0</b></li>'}
                </ul>
              </div>
            </div>
            <div class="bd-verdict ${diffOk ? 'ok' : 'ng'}">
              <span class="vi">${diffOk ? '✔' : '▲'}</span>
              <div>
                <div class="vt num">${diffOk ? ('余裕あり ' + esc(yenSigned(diff))) : (esc(yen(Math.abs(diff))) + ' 不足')}<small>差引過不足</small></div>
                <div class="vs">${diffOk ? '今月の予定支払いは口座残高で足ります' : '10日までに資金移動が必要です'}</div>
              </div>
            </div>
          </div>

          <div class="bd-panel">
            <div class="bd-ph"><h3>今月の納税・定例支払い</h3><span class="note">土日祝は翌営業日へ自動スライド</span></div>
            <ul class="bd-due">${payRows || '<li style="display:block;color:#4f6157;font-size:13px">登録されている予定はありません</li>'}</ul>
            <div class="bd-due-note">「納付済にする」を押したときだけ状態が変わります。資金移動や実際の納付は自動で行いません。</div>
          </div>
        </div>

        <div class="bd-kgrid2">
          <div class="bd-panel">
            <div class="bd-ph"><h3>freee 直近収支（3か月）</h3><span class="note">単位：万円（営業収支）</span></div>
            <div class="bd-chart num">${chartBars || '<p style="grid-column:1/-1;text-align:center;color:#4f6157">データなし</p>'}</div>
            <div class="bd-lg"><span><i style="background:#7fae90"></i>売上</span><span><i style="background:#e2b27a"></i>経費</span></div>
            <table class="bd-ftbl num">
              <thead><tr><th>月</th><th>売上</th><th>経費</th><th>差引</th></tr></thead>
              <tbody>${plTableRows}</tbody>
            </table>
          </div>

          <div class="bd-panel">
            <div class="bd-ph"><h3>freee 未処理明細</h3><span class="note">定型は自動登録ルールへ</span></div>
            <div class="bd-exc">
              <div class="row${unprocCnt === 0 ? ' zero' : ''}">
                <span class="n num">${unprocCnt}</span>
                <div class="tx">freee 未処理の明細：${unprocCnt}件<small>${unprocCnt === 0 ? '未処理はありません' : '直近の上位3件を表示しています'}</small></div>
              </div>
              ${excList}
            </div>
          </div>
        </div>
      </section>

      <section id="bd_soumu" class="bd-soumu">
        <div class="bd-sec-h s"><span class="mk">総務</span><h2>総務ボード</h2><span class="ro">見るだけ</span><span class="rt">完了した人は出しません</span></div>
        <div class="bd-panel">
          <div class="bd-ph"><h3>未完了の人</h3><span class="note">足りない項目だけを赤・紫で出します</span></div>
          <div class="bd-sumb">
            <div class="bd-sb"><span>✍️ 契約書署名</span><b class="num${!(cnts.sign > 0) ? ' z' : ''}">${cnts.sign || 0}<small>名</small></b></div>
            <div class="bd-sb"><span>🏦 給与口座・<br class="bd-brm">マイナンバー</span><b class="num${!(cnts.me > 0) ? ' z' : ''}">${cnts.me || 0}<small>名</small></b></div>
            <div class="bd-sb"><span>📝 入社手続き</span><b class="num${!(cnts.onboard > 0) ? ' z' : ''}">${cnts.onboard || 0}<small>名</small></b></div>
            <div class="bd-sb"><span>📚 法定研修</span><b class="num${!(cnts.training > 0) ? ' z' : ''}">${cnts.training || 0}<small>名</small></b></div>
          </div>
          <div class="bd-chips">
            <button type="button" class="bd-chip${ST.filter === 'all' ? ' on' : ''}" data-flt="all">すべて ${allItems.length}</button>
            <button type="button" class="bd-chip${ST.filter === 'sign' ? ' on' : ''}" data-flt="sign">契約署名 ${cnts.sign || 0}</button>
            <button type="button" class="bd-chip${ST.filter === 'me' ? ' on' : ''}" data-flt="me">入社・口座 ${meOnboardCnt}</button>
            <button type="button" class="bd-chip${ST.filter === 'training' ? ' on' : ''}" data-flt="training">法定研修 ${cnts.training || 0}</button>
          </div>
          ${visItems.length ? `
            <table class="bd-pp">
              <thead><tr><th style="width:22%">氏名</th><th>足りない項目</th><th style="width:15%">元の画面</th></tr></thead>
              <tbody>${soumuTableRows}</tbody>
            </table>
            <div class="bd-pcards">${soumuCards}</div>
          ` : '<div class="bd-empty">✔ 該当する未完了の職員はいません</div>'}
          <div class="bd-only">※ 完了済みの職員は表示しません。届出期限は入社日から自動で計算します（健保・厚年は5日以内、雇用保険は翌月10日まで。<span class="nw">土日祝は翌営業日</span>）。</div>
        </div>

        <div class="bd-panel bd-tools">
          <div class="bd-ph"><h3>よく使う設定・作業<small>入力が必要なものだけ</small></h3></div>
          <div class="bd-tgrid">
            <a class="bd-tl" href="#payroll"><span class="ic">💰</span><span><b>給与下準備</b><small>給与入力一覧・打刻漏れ集計</small></span><span class="ar">›</span></a>
            <a class="bd-tl" href="#staff"><span class="ic">👥</span><span><b>職員マスタ</b><small>所属・兼務・職責</small></span><span class="ar">›</span></a>
            <a class="bd-tl" href="#dakoku-settings"><span class="ic">⏱</span><span><b>打刻設定</b><small>事業所・半径・職員割当</small></span><span class="ar">›</span></a>
            <a class="bd-tl" href="#me"><span class="ic">📝</span><span><b><span class="nw">入社手続き</span><span class="nw">フォーム</span></b><small>給与口座・マイナンバーほか</small></span><span class="ar">›</span></a>
          </div>
        </div>
      </section>
    </div>`;

    // Events
    const rbtn = document.getElementById('bd_reload');
    if (rbtn) rbtn.onclick = () => load(true);
    v.querySelectorAll('[data-jump]').forEach(el => {
      el.onclick = () => {
        const t = document.getElementById(el.dataset.jump);
        if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
    });
    v.querySelectorAll('[data-flt]').forEach(el => {
      el.onclick = () => { ST.filter = el.dataset.flt; paint(); };
    });
    v.querySelectorAll('[data-exp]').forEach(el => {
      el.onclick = () => { const k = el.dataset.exp; ST.expanded[k] = !ST.expanded[k]; paint(); };
    });
    v.querySelectorAll('[data-pay-id]').forEach(el => {
      el.onclick = async () => {
        const id = Number(el.dataset.payId);
        const nextPaid = el.dataset.paid !== '1';
        if (typeof DEMO !== 'undefined' && DEMO) {
          const row = (ST.data.keiri.payments || []).find(p => p.id === id);
          if (row) {
            row.paid = nextPaid;
            ST.data.keiri.unpaid_total = ST.data.keiri.payments.filter(p => !p.paid).reduce((a, b) => a + Number(b.amount || 0), 0);
            ST.data.keiri.balance_diff = Number(ST.data.keiri.bank_balance || 0) - ST.data.keiri.unpaid_total;
          }
          paint();
          return;
        }
        ST.busyId = id; ST.err = ''; paint();
        try {
          await rpc('keiri_payment_toggle', { p_id: id, p_paid: nextPaid });
          await load(true);
        } catch (e) {
          ST.err = (e && e.message) ? e.message : '状態の更新に失敗しました';
          ST.busyId = null; paint();
        }
      };
    });
  }

  async function load(silent) {
    if (!silent) { ST.loading = true; ST.err = ''; paint(); }
    try {
      if (typeof DEMO !== 'undefined' && DEMO) {
        ST.data = demoData();
      } else {
        const body = ST.month ? { p_month: ST.month } : {};
        ST.data = await rpc('soumu_keiri_board_get', body);
      }
      ST.err = '';
    } catch (e) {
      ST.err = (e && e.message) ? e.message : '読み込みに失敗しました（会長・事務のみ閲覧できます）';
    } finally {
      ST.loading = false;
      ST.busyId = null;
      paint();
    }
  }

  window.renderBoard = async function () {
    injectCss();
    await load(false);
  };
})();
