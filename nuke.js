// 抜け一覧（検め帳）#nuke。記録・署名・計画の抜けを事業所ごとに出す（会長承認 2026-12-12）。
// データ: v_gap_items / v_gap_summary（supabase/gap_list.sql）。見られるのは会長と can_manage()（事務・管理者・児発管）。ほかの人は0件。
// 職員別の依頼は土曜 9:00 の pg_cron（gap_register_todos, supabase/gap_todo.sql）が staff_todo に登録する。この画面は読むだけ。
const NK = { office: 'all', rank: null };
const NK_OFF = [['金斗雲', '#E8833A'], ['茶夢', '#8B5E3C'], ['レオ', '#4A90D9']];
const NK_KIND = [['unsigned', '未署名', 'u'], ['empty', '内容空欄', 'e'], ['autofill_review', '自動補完の要確認', 'a'], ['plan', '計画の期限・未了', 'p']];
const nkCan = () => (typeof IS_CHAIR !== 'undefined' && IS_CHAIR) || (typeof canManage === 'function' && canManage());
const nkMd = s => s ? String(s).slice(5).replace(/^0/, '').replace('-0', '/').replace('-', '/') : '';
const nkYm = ym => ym ? Number(ym.slice(5)) + '月分' : '';
const nkNm = s => String(s || '').replace(/[\s　]/g, '');
// 抜け合計：自動補完の要確認は本当の抜けと別に数えるので入れない
const nkReal = rows => rows.filter(r => r.kind !== 'autofill_review');
async function nkLoad() {
  const [items, summ] = await Promise.all([sb('v_gap_items?select=*&order=office,kind,item_date'), sb('v_gap_summary?select=*')]);
  if (!NK.rank) {
    try { NK.rank = await sb('rpc/rank_list', { method: 'POST', body: '{}' }) || []; } catch (e) { NK.rank = []; }
  }
  return { items: items || [], summ: summ || [] };
}
const nkRankOf = name => { const n = nkNm(name); const r = (NK.rank || []).find(x => nkNm(x.name) === n); return r ? r.rank : ''; };
const nkWho = name => { const rk = nkRankOf(name); return (rk ? rk + ' ' : '') + esc(name || '（記入者なし）'); };
function nkCss() {
  if (document.getElementById('nk_css')) return;
  document.head.insertAdjacentHTML('beforeend', '<style id="nk_css">' + [
    '.nk{--nk-red:#c4452c;--nk-amber:#b7791f;--nk-auto:#6b5aa7;--nk-night:#2c3a6b;--nk-g:#2f7350;--nk-line:#e2d9c4;--nk-sub:#4f6157;--nk-gold:#e9b949}',
    '.nk .nk-title{display:flex;align-items:flex-end;gap:6px 16px;flex-wrap:wrap;margin:12px 0 2px}',
    '.nk .nk-title .nk-h{font-family:"Kaisei Opti",serif;font-weight:700;line-height:1.2;font-size:34px!important;margin:0!important;white-space:nowrap;display:block!important}.nk .nk-alias{font-family:"Kaisei Opti",serif;color:var(--nk-sub);font-size:17px;padding-bottom:6px}',
    '.nk .nk-stamp{margin-left:auto;width:76px;height:76px;border:3px solid var(--nk-red);color:var(--nk-red);border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;transform:rotate(-6deg);font-family:"Kaisei Opti",serif;font-weight:700;line-height:1.05;background:rgba(196,69,44,.05)}',
    '.nk .nk-stamp b{font-size:30px}.nk .nk-stamp small{font-size:12px}',
    '.nk .nk-lead{color:var(--nk-sub);font-size:15px;margin:2px 0 12px}',
    '.nk .nk-tabs{display:flex;gap:6px;margin-bottom:10px}.nk .nk-tabs a{text-align:center;text-decoration:none;flex:1;margin:0!important;min-height:0!important;padding:7px 0!important;border-radius:99px!important;border:1.5px solid var(--nk-line)!important;background:#fff!important;color:#21302a!important;font-weight:700;font-size:14px!important;width:auto!important;box-shadow:none!important}',
    '.nk .nk-tabs a.on{background:var(--nk-g)!important;border-color:var(--nk-g)!important;color:#fff!important}',
    '.nk .nk-dl{display:flex;gap:14px;margin-bottom:14px}.nk .nk-dlc{flex:1.25;background:var(--nk-night);color:#fff;border-radius:22px;padding:12px 20px}',
    '.nk .nk-dlc .k{font-size:14px;opacity:.88}.nk .nk-dlc .big{font-family:"Kaisei Opti",serif;font-size:36px;font-weight:700;line-height:1.15}.nk .nk-dlc .big small{font-size:18px}',
    '.nk .nk-bar{height:10px;background:rgba(255,255,255,.2);border-radius:99px;margin:6px 0 4px;position:relative}.nk .nk-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:99px;background:var(--nk-gold)}',
    '.nk .nk-dlc .ft{font-size:13.5px;opacity:.9}.nk .nk-dlc.old{flex:1;background:#fff;color:#21302a;border:2px solid var(--nk-red)}.nk .nk-dlc.old .big{color:var(--nk-red)}.nk .nk-dlc.ok{border-color:var(--nk-g)}.nk .nk-dlc.ok .big{color:var(--nk-g)}',
    '.nk .nk-sum{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:16px}',
    '.nk .nk-sc{background:#fffefa;border:1px solid var(--nk-line);border-radius:18px;padding:10px 14px;box-shadow:0 10px 22px -16px rgba(33,48,42,.45)}',
    '.nk .nk-sc .n,.nk .nk-chip .n{font-family:"Kaisei Opti",serif;font-weight:700;line-height:1.1}.nk .nk-sc .n{font-size:32px}.nk .nk-sc .l{font-weight:700;font-size:14px}.nk .nk-sc .d{font-size:12.5px;color:var(--nk-sub)}',
    '.nk .u .n{color:var(--nk-red)}.nk .e .n{color:var(--nk-amber)}.nk .a .n{color:var(--nk-auto)}.nk .p .n{color:var(--nk-night)}',
    '.nk .nk-sc.a,.nk .nk-chip.a{border:1.5px dashed var(--nk-auto);background:#f7f4fc}',
    '.nk .nk-off{background:#fffefa;border:1px solid var(--nk-line);border-radius:22px;margin-bottom:16px;box-shadow:0 10px 22px -16px rgba(33,48,42,.45);overflow:hidden}',
    '.nk .nk-oh{display:flex;align-items:center;flex-wrap:wrap;gap:4px 14px;padding:12px 20px;border-left:10px solid var(--c)}.nk .nk-oh .nk-h4{font-weight:700;line-height:1.2;font-family:"Kaisei Opti",serif!important;font-size:26px!important;margin:0!important}',
    '.nk .nk-oh .who{font-size:14px;color:var(--nk-sub)}.nk .nk-oh .tot{margin-left:auto;font-weight:700;font-size:15px}.nk .nk-oh .tot b{font-family:"Kaisei Opti",serif;font-size:28px;color:var(--nk-red)}',
    '.nk .nk-chips{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:0 20px 12px 30px}',
    '.nk .nk-chip{border-radius:14px;padding:6px 12px;border:1.5px solid var(--nk-line);background:#fcfaf3}.nk .nk-chip .n{font-size:26px}.nk .nk-chip .l{font-size:13px;font-weight:700}',
    '.nk .nk-chip.z{opacity:.5}.nk .nk-chip.z .n{color:#8a958e}.nk .nk-chip.u:not(.z){border-color:#e8b9ae;background:#fdf1ee}',
    '.nk details.nk-rw{border-top:1px solid var(--nk-line)}',
    '.nk .nk-rw summary{display:grid;grid-template-columns:170px 1fr 220px 24px;gap:12px;align-items:center;padding:9px 20px 9px 30px;cursor:pointer;list-style:none;font-size:16px}',
    '.nk .nk-rw summary::-webkit-details-marker{display:none}.nk .nk-rw summary::after{content:"▸";color:var(--nk-g);font-weight:700;justify-self:end}.nk .nk-rw[open] summary::after{content:"▾"}',
    '.nk .nk-rw .sub{display:block;font-size:13px;color:var(--nk-sub)}.nk .nk-rw .age{font-size:13.5px;color:var(--nk-sub)}.nk .nk-rw .age b{color:var(--nk-red)}',
    '.nk .nk-tag{display:inline-block;border-radius:99px;padding:1px 10px;font-size:12.5px;font-weight:700;color:#fff;background:var(--nk-red);white-space:nowrap}',
    '.nk .nk-tag.e{background:var(--nk-amber)}.nk .nk-tag.a{background:var(--nk-auto)}.nk .nk-tag.p{background:var(--nk-night)}.nk .nk-tag.w{background:#8a958e}.nk .nk-tag.q{background:#a0522d}.nk .nk-tag.s{background:#2f6f8f}',
    '.nk .nk-list{padding:4px 20px 12px 30px;background:#fbfaf6}.nk .nk-li{display:flex;align-items:center;gap:10px;padding:5px 0;border-bottom:1px dashed #eee6d4;font-size:15px}',
    '.nk .nk-li:last-child{border-bottom:0}.nk .nk-li span{flex:1}.nk .nk-li a{background:var(--nk-g);color:#fff;border-radius:10px;padding:4px 12px;font-weight:700;font-size:14px;text-decoration:none;white-space:nowrap}',
    '.nk .nk-none{padding:10px 30px 14px;color:var(--nk-sub);font-size:15px}',
    '.nk .nk-note{background:#fff8e1;border:1.5px dashed var(--nk-gold);border-radius:14px;padding:8px 14px;font-size:13.5px;margin-top:10px}',
    '@media (min-width:900px){.nk .nk-tabs{display:none}.nk .nk-title .nk-h{font-size:44px!important}.nk .nk-lead{font-size:18px}.nk .nk-dlc .big{font-size:42px}.nk .nk-sc .n{font-size:38px}.nk .nk-sc .l{font-size:17px}.nk .nk-sc .d{font-size:15px}.nk .nk-oh .nk-h4{font-size:32px!important}.nk .nk-chip .n{font-size:30px}.nk .nk-chip .l{font-size:15px}.nk .nk-rw summary{font-size:18px}.nk .nk-rw .sub{font-size:15px}.nk .nk-li{font-size:17px}}',
    '@media (max-width:899px){.nk .nk-dl{flex-direction:column;gap:10px}.nk .nk-sum{grid-template-columns:1fr 1fr;gap:8px}.nk .nk-chips{grid-template-columns:1fr 1fr;padding:0 14px 10px 20px}',
    '.nk .nk-oh{padding:10px 14px}.nk .nk-rw summary{grid-template-columns:1fr 20px;padding:9px 14px 9px 20px;gap:2px 8px}.nk .nk-rw summary>*{grid-column:1}.nk .nk-rw summary::after{grid-column:2;grid-row:1/4}',
    '.nk .nk-list{padding:4px 14px 10px 20px}.nk .nk-title .nk-h{font-size:30px!important}.nk .nk-alias{order:3;width:100%;padding:0;font-size:14px}.nk .nk-stamp{width:58px;height:58px}.nk .nk-stamp b{font-size:22px}}'
  ].join('') + '</style>');
}
function nkItemList(rows) {
  return '<div class="nk-list">' + rows.slice(0, 60).map(r => '<div class="nk-li"><span>' + esc(nkMd(r.item_date)) + '　' + esc(r.user_name || '') + (r.staff_name ? '　<small>' + esc(r.staff_name) + '</small>' : '') + (r.kind === 'plan' ? '　<small>' + esc(r.label) + '</small>' : '') + '</span><a href="' + esc(r.link) + '">開く</a></div>').join('') + (rows.length > 60 ? '<p class="nk-li">ほか ' + (rows.length - 60) + ' 件</p>' : '') + '</div>';
}
function nkRow(tag, cls, main, sub, age, rows) {
  return '<details class="nk-rw"><summary><span><span class="nk-tag ' + cls + '">' + tag + '</span></span><span>' + main + '<span class="sub">' + sub + '</span></span><span class="age">' + age + '</span></summary>' + nkItemList(rows) + '</details>';
}
const nkRange = rows => { const ds = rows.map(r => r.item_date).filter(Boolean).sort(); return ds.length ? nkMd(ds[0]) + '〜' + nkMd(ds[ds.length - 1]) : ''; };
const nkGroup = (rows, key) => { const m = new Map(); rows.forEach(r => { const k = key(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }); return [...m.entries()].sort((a, b) => b[1].length - a[1].length); };
function nkOffice(name, color, items) {
  const rows = items.filter(r => r.office === name), real = nkReal(rows);
  const cnt = k => rows.filter(r => r.kind === k).length;
  const lab = { unsigned: name === 'レオ' ? '未署名（レオは保護者確認）' : '未署名', empty: name === 'レオ' ? '日誌・実績の空欄' : '内容空欄', autofill_review: '自動補完の要確認', plan: name === '金斗雲' ? '計画（期間が空欄など）' : '計画の期限・未了' };
  const chips = NK_KIND.map(([k, , c]) => { const n = cnt(k); return '<div class="nk-chip ' + c + (n ? '' : ' z') + '"><div class="n">' + n + '</div><div class="l">' + lab[k] + '</div></div>'; }).join('');
  let html = '';
  // 未署名：職員ごと。利用者1人の全職員分が未署名は「取り方を確認」で別にまとめる。会長の分は依頼にしない
  const uns = rows.filter(r => r.kind === 'unsigned');
  nkGroup(uns.filter(r => !r.ambiguous && !r.is_chair && !r.assigned_sign), r => r.staff_name || '').forEach(([s, rs]) => {
    const o5 = rs.filter(r => r.age_days > 5).length;
    html += nkRow('未署名', '', nkWho(s) + '　' + rs.length + '件', nkRange(rs), '5日より前 <b>' + o5 + '件</b>（依頼の対象）', rs);
  });
  nkGroup(uns.filter(r => r.assigned_sign), r => r.user_ref || '').forEach(([, rs]) => {
    const who = rs[0].assigned_to ? String(rs[0].assigned_to).replace(/[\s　]/g, '').replace(/(シズカ|さん)$/, '') : '担当';
    const via = rs[0].assigned_via === 'wednesday' ? '水曜の連絡で' : '';
    const o5 = rs.filter(r => r.age_days > 5).length;
    html += nkRow('署名担当', 's', esc(rs[0].user_name || '') + 'さんの署名（' + esc(who) + 'さんが' + via + '取る）　' + rs.length + '件', '土曜の職員への依頼には入れません' + (via ? '。' + esc(who) + 'さんへの水曜の署名連絡で扱います' : ''), '5日より前 ' + o5 + '件　' + nkRange(rs), rs);
  });
    nkGroup(uns.filter(r => r.ambiguous && !r.assigned_sign), r => r.user_ref || '').forEach(([, rs]) => {
    html += nkRow('取り方を確認', 'q', esc(rs[0].user_name || '') + ' さんの記録　' + rs.length + '件', 'この方だけ全職員分が未署名です。職員の抜けとは限らないので、依頼は出しません', nkRange(rs), rs);
  });
  const ch = uns.filter(r => r.is_chair && !r.ambiguous && !r.assigned_sign);
  if (ch.length) html += nkRow('会長分', 'w', '会長の分　' + ch.length + '件', '依頼は出しません', nkRange(ch), ch);
  nkGroup(rows.filter(r => r.kind === 'empty'), r => (r.is_chair ? '会長' : r.staff_name || '') + '|' + r.label).forEach(([k, rs]) => {
    const s = rs[0].is_chair ? '会長の分' : rs[0].staff_name ? nkWho(rs[0].staff_name) : rs[0].label;
    html += nkRow('空欄', 'e', s + '　' + rs.length + '件', esc(rs[0].label) + '　' + nkRange(rs), rs[0].is_chair ? '依頼は出しません' : '', rs);
  });
  nkGroup(rows.filter(r => r.kind === 'autofill_review'), r => r.staff_name || '').forEach(([s, rs]) => {
    html += nkRow('要確認', 'a', (s ? nkWho(s) + '　' : '自動で写した記録　') + rs.length + '件', '【自動補完…要確認】の印あり。内容を見て直してください　' + nkRange(rs), '', rs);
  });
  nkGroup(rows.filter(r => r.kind === 'plan'), r => r.label).forEach(([lb, rs]) => {
    const due = rs.map(r => r.age_days).filter(x => x !== null && x !== undefined);
    const left = due.length ? Math.min(...due.map(x => -x)) : null;
    html += nkRow('計画', 'p', esc(lb) + '　' + rs.length + '件', rs.map(r => esc(r.user_name || '')).slice(0, 4).join('・') + (rs.length > 4 ? ' ほか' : ''), left === null ? '期限は判定できません' : left < 0 ? '期限を <b>' + (-left) + '日</b> 過ぎています' : '期限まで あと <b>' + left + '日</b>', rs);
  });
  if (!html) html = '<p class="nk-none">抜けはありません。</p>';
  return '<section class="nk-off" style="--c:' + color + '"><div class="nk-oh"><div class="nk-h4">' + name + '</div><span class="tot">抜け合計 <b>' + real.length + '</b> 件</span></div><div class="nk-chips">' + chips + '</div>' + html + '</section>';
}
async function renderNuke() {
  const back = '<button class="back" onclick="location.hash=\'\'">← トップへ</button>';
  if (typeof DEMO !== 'undefined' && DEMO) { $('view').innerHTML = back + '<h3>抜け一覧</h3><p>見本モードでは表示しません（ログイン後に開きます）。</p>'; return; }
  if (!nkCan()) { $('view').innerHTML = back + '<h3>抜け一覧</h3><p>この画面は会長と、事務・管理者・児発管のかたが使います。</p>'; return; }
  nkCss();
  $('view').innerHTML = back + '<p>読み込み中…</p>';
  let D; try { D = await nkLoad(); } catch (e) { $('view').innerHTML = back + '<p>読めませんでした：' + esc(e.message) + '</p>'; return; }
  NK.D = D; nkDraw();
}
function nkDraw() {
  const back = '<button class="back" onclick="location.hash=\'\'">← トップへ</button>';
  const D = NK.D, all = D.items, s0 = D.summ[0] || {};
  const items = NK.office === 'all' ? all : all.filter(r => r.office === NK.office);
  const real = nkReal(all);
  const uns = all.filter(r => r.kind === 'unsigned');
  const tgt = uns.filter(r => r.bill_ym === s0.target_ym), prev = uns.filter(r => r.bill_ym === s0.prev_ym), older = uns.filter(r => s0.prev_ym && r.bill_ym < s0.prev_ym);
  const byOff = rs => NK_OFF.map(([o]) => [o, rs.filter(r => r.office === o).length]).filter(x => x[0] !== 'レオ').map(([o, n]) => o + ' <b>' + n + '件</b>').join('・');
  const days = s0.days_left ?? null, pct = days === null ? 0 : Math.max(4, Math.min(100, Math.round((31 - days) / 31 * 100)));
  const prevDl = s0.target_ym ? (() => { const [y, m] = s0.target_ym.split('-').map(Number); return m + '/10'; })() : '';
  const dl = s0.today ? '<div class="nk-dl"><div class="nk-dlc"><div class="k">次の請求締め（' + nkYm(s0.target_ym) + '）　' + esc(nkMd(s0.next_deadline)) + '</div><div class="big">あと' + days + '<small>日</small></div><div class="nk-bar"><i style="width:' + pct + '%"></i></div><div class="ft">' + nkYm(s0.target_ym) + 'の未署名：' + byOff(tgt) + '</div></div>'
    + '<div class="nk-dlc old' + (prev.length + older.length ? '' : ' ok') + '"><div class="k">' + nkYm(s0.prev_ym) + 'の締め（' + prevDl + '）は過ぎました</div><div class="big">未署名 ' + prev.length + '<small>件</small></div><div class="ft">' + byOff(prev) + (older.length ? '　それより前の月も <b>' + older.length + '件</b>' : '') + '</div></div></div>' : '';
  const kc = k => all.filter(r => r.kind === k);
  const det = k => NK_OFF.map(([o]) => [o, kc(k).filter(r => r.office === o).length]).filter(x => x[1]).map(x => x[0] + x[1]).join('・') || 'なし';
  const sum = '<div class="nk-sum">' + NK_KIND.map(([k, l, c]) => '<div class="nk-sc ' + c + '"><div class="n">' + kc(k).length + '</div><div class="l">' + l + '</div><div class="d">' + (k === 'autofill_review' ? '本当の抜けとは別に数えます' : det(k)) + '</div></div>').join('') + '</div>';
  const tabs = '<div class="nk-tabs">' + [['all', 'すべて'], ...NK_OFF.map(([o]) => [o, o])].map(([k, l]) => '<a href="javascript:void 0" class="' + (NK.office === k ? 'on' : '') + '" onclick="NK.office=\'' + k + '\';nkDraw()">' + l + '</a>').join('') + '</div>';
  const now = new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  $('view').innerHTML = back + '<div class="nk"><div class="nk-title"><div class="nk-h">抜け一覧</div><span class="nk-alias">検め帳（あらためちょう）</span><div class="nk-stamp"><small>抜け</small><b>' + real.length + '</b><small>件</small></div></div>'
    + '<p class="nk-lead">記録・署名・計画の抜けを、事業所ごとに出します。' + esc(now) + ' 時点。開くたびに数え直します。</p>' + tabs + dl + sum
    + NK_OFF.filter(([o]) => NK.office === 'all' || NK.office === o).map(([o, c]) => nkOffice(o, c, items)).join('')
    + '<div class="nk-note">「自動補完の要確認」は本当の抜けとは別に数えます。内容を直して印を消すと、ここから消えます。<br>職員ごとの依頼は毎週土曜9時に自動で登録します（会長の分・直近5日の未署名・「取り方を確認」のものは依頼にしません。同じ依頼が開いていれば重ねません）。</div></div>';
}
// トップの「総務」の欄にタイル（会長と事務・管理者・児発管だけ）
async function nukeTile() {
  if (!nkCan() || (typeof DEMO !== 'undefined' && DEMO)) return;
  const sl = document.getElementById('soumu_slot'); if (!sl || document.getElementById('nuke_tile')) return;
  const html = '<div class="grid"><a id="nuke_tile" class="tile" href="#nuke" style="border-top:4px solid #c4452c"><span>📜</span>抜け一覧<small>記録・署名・計画の抜け（検め帳）</small></a></div>';
  sl.insertAdjacentHTML('beforeend', html);
  try { const s = await sb('v_gap_summary?select=kind,n'); const n = (s || []).filter(r => r.kind !== 'autofill_review').reduce((a, r) => a + r.n, 0); const t = document.getElementById('nuke_tile'); if (t && n) t.insertAdjacentHTML('afterbegin', '<span class="badge">' + n + '</span>'); } catch (e) { }
}
// 会長ページの上の合計の枠
async function nukeChairBox() {
  const el = document.getElementById('nuke_chair'); if (!el) return;
  try {
    const s = await sb('v_gap_summary?select=office,kind,n,n_prev,n_target,days_left,target_ym,prev_ym');
    const real = (s || []).filter(r => r.kind !== 'autofill_review'), tot = real.reduce((a, r) => a + r.n, 0);
    const au = (s || []).filter(r => r.kind === 'autofill_review').reduce((a, r) => a + r.n, 0);
    const un = (s || []).filter(r => r.kind === 'unsigned'), prev = un.reduce((a, r) => a + r.n_prev, 0), s0 = (s || [])[0] || {};
    const per = NK_OFF.map(([o]) => o + ' ' + real.filter(r => r.office === o).reduce((a, r) => a + r.n, 0)).join('・');
    el.innerHTML = '<a href="#nuke" class="card" style="display:flex;align-items:center;gap:16px;text-decoration:none;color:inherit;border-left:8px solid #c4452c;padding:12px 16px"><div style="font-family:\'Kaisei Opti\',serif;font-size:40px;font-weight:700;color:#c4452c;line-height:1">' + tot + '</div><div style="flex:1"><b style="font-size:19px">抜け一覧（検め帳）</b><div style="font-size:15px;color:#4f6157">' + per + (au ? '　自動補完の要確認 ' + au : '') + '</div><div style="font-size:15px">' + (s0.days_left !== undefined ? '次の締めまで あと<b>' + s0.days_left + '日</b>　' : '') + (prev ? nkYm(s0.prev_ym) + 'の未署名 <b style="color:#c4452c">' + prev + '件</b>（締め過ぎ）' : '') + '</div></div><span style="font-size:22px;color:#2f7350">›</span></a>';
  } catch (e) { el.innerHTML = ''; }
}
