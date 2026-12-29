// レオ 利用料実費請求（#leo/jippi）：利用料・お昼代・おやつ代を児童ごとに。LINE文面をコピー→担当者が公式LINEで手動送信。保護者への自動送信はしない
// お昼・おやつ：今日の日誌（leo_meal_record）を保存すると、日別と月合計にたまる。昼食は「あり」の日が1回300円、おやつは「あり」のときの金額。利用料は「上限額管理結果を反映」ボタン（上限管理botがメールを読む→結果票→利用料。下の jiReflect）で自動計算の値を入れる（規則は jippi_burden_lib.js。手で直した利用料は burden_manual で守り、上書きしない）。支払いリンクはこの画面から作る（Squareのトークンは Edge Function だけ。画面には出さない）
let JI_MONTH = (() => { const t = today(), y = +t.slice(0, 4), m = +t.slice(5, 7); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; })();
let JI_ROWS = [];
let JI_MSG = '';
let JI_BUSY = false;
let JI_DEMO = null;
let JI_CALC = {};      // 児童名 → 計算した利用料（JippiBurden.compute の戻り値）
let JI_CALC_ERR = '';  // 計算できなかった理由（空なら計算できた）
const jiMk = d => { const [y, m] = JI_MONTH.split('-').map(Number), n = new Date(y, m - 1 + d, 1); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`; };
const jiYen = n => Number(n).toLocaleString('ja-JP') + '円';
const jiAmt = r => Number(r.lunch) + Number(r.snack) + Number(r.burden || 0) + Number(r.adjust_yen || 0);
// 保存済みリンクが今の合計で作られたものか。違えば古い金額のリンク（Square の支払いリンクは金額固定なので作り直すしかない）
const jiStale = r => !!r.pay_link && Number(r.pay_link_amount) !== jiAmt(r);
const jiLinkOk = r => !!r.pay_link && !jiStale(r);
function jiPayHtml(r) {
  if (jiAmt(r) <= 0 && !r.paid_at) return '—';
  if (r.paid_at) {
    const when = new Date(r.paid_at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    return `支払済み<br><small>${esc(when)}</small>`;
  }
  return '未払い';
}
// 一覧の「支払」のらん（合計の右）。支払済みなら緑の「✓ 済」と日付（12/3）、それ以外はうすい「—」
function jiPaidMark(r) {
  if (r.paid_at) {
    const d = new Date(r.paid_at).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric' });
    return `<span class="jx-paid" title="支払済み"><b>✓ 済</b><small>${esc(d)}</small></span>`;
  }
  return '<span class="jx-nopay">—</span>';
}

const jiSay = t => { JI_MSG = t; const m = $('jmsg'); if (m) m.textContent = t; };
const jiSummary = r => {
  const p = [];
  if (r.created) p.push('作成 ' + r.created + '件');
  if (r.unchanged) p.push('そのまま ' + r.unchanged + '件');
  if (r.zero) p.push('0円は ' + r.zero + '件');
  if (r.failed) p.push('失敗 ' + r.failed + '件');
  if (r.missing) p.push('この月にその児童はいません');
  return p.join('、') || '対象がありません。';
};
// 日別明細（保護者ページ kakunin.html と同じ折りたたみ）。品目は出さず「おやつ」で統一、利用料は月額なので日別にしない。
// 職員画面では月の金額と日別合計が違っても出し、ずれを警告する（保護者ページでは出さない）
function jiDaysHtml(days, lunch, snack) {
  lunch = Number(lunch || 0); snack = Number(snack || 0);
  const ds = (days || []).filter(d => d && d.day && (Number(d.lunch || 0) > 0 || Number(d.snack || 0) > 0)).sort((a, b) => a.day < b.day ? -1 : 1);
  if (!ds.length && lunch + snack <= 0) return '';
  const sl = ds.reduce((a, d) => a + Number(d.lunch || 0), 0), ss = ds.reduce((a, d) => a + Number(d.snack || 0), 0);
  const warn = [];
  if (sl !== lunch) warn.push(`お昼は月の金額（${jiYen(lunch)}）と日別の合計（${jiYen(sl)}）が${jiYen(Math.abs(lunch - sl))}ずれています`);
  if (ss !== snack) warn.push(`おやつは月の金額（${jiYen(snack)}）と日別の合計（${jiYen(ss)}）が${jiYen(Math.abs(snack - ss))}ずれています`);
  const showLunch = lunch > 0 || sl > 0, showSnack = snack > 0 || ss > 0;
  const wd = d => { const t = new Date(d + 'T00:00:00+09:00'); return `${t.getMonth() + 1}/${t.getDate()}（${'日月火水木金土'[t.getDay()]}）`; };
  const cell = v => `<td style="text-align:right;white-space:nowrap">${Number(v || 0) ? jiYen(v) : '－'}</td>`;
  const table = ds.length ? `<table style="border-collapse:collapse;margin:6px 0;font-size:14px"><tr><th style="text-align:left">日付</th>${showLunch ? '<th>お昼</th>' : ''}${showSnack ? '<th>おやつ</th>' : ''}</tr>
    ${ds.map(d => `<tr style="border-top:1px solid #eee"><td style="padding:2px 10px 2px 0">${wd(d.day)}</td>${showLunch ? cell(d.lunch) : ''}${showSnack ? cell(d.snack) : ''}</tr>`).join('')}
    <tr style="border-top:2px solid #ccc;font-weight:bold"><td>日別の計</td>${showLunch ? cell(sl) : ''}${showSnack ? cell(ss) : ''}</tr></table>` : '<p class="note">日別のデータがありません（今日の日誌に食事・おやつがまだありません）。</p>';
  return `<details class="ji-days" ontoggle="var c=this.closest('[data-jxc]');if(c)JI_DAYSOPEN[c.dataset.jxc]=this.open"${warn.length ? ' data-warn="1"' : ''}><summary style="cursor:pointer;color:#e8833a">日別の明細を見る（${ds.length}日）${warn.length ? ' <b style="color:#b00">⚠ ずれあり</b>' : ''}</summary>
    ${warn.map(w => `<p style="color:#b00;margin:4px 0">⚠ ${w}。保護者ページには明細が出ません。</p>`).join('')}${table}</details>`;
}
async function jiDaysFor(ym) {
  if (DEMO) return [{ child: '児童A', day: ym + '-02', lunch: 600, snack: 150 }, { child: '児童A', day: ym + '-06', lunch: 0, snack: 150 }, { child: '児童C', day: ym + '-09', lunch: 800, snack: 150 }];
  try { return await sb(`leo_jippi_day?ym=eq.${ym}&select=child,day,lunch,snack&order=day`); } catch (e) { return []; }
}
const jiDaysBy = list => { const m = {}; (list || []).forEach(d => { if (d && d.day) (m[d.child] = m[d.child] || []).push(d); }); return m; };
function jiDemoRows() {
  if (!JI_DEMO) JI_DEMO = [{ child: '児童A', guardian: '保護者A', lunch: 600, snack: 300, burden: 0, pay_link: null, pay_link_amount: null, sent: false }];
  JI_DEMO.forEach(r => { r.ym = JI_MONTH; });
  return JI_DEMO;
}
function jiText(r) {
  const m = +JI_MONTH.slice(5), name = String(r.child).replace(/\s/g, '');
  const link = jiLinkOk(r) ? r.pay_link : '（支払いリンク未作成）';
  const adj = Number(r.adjust_yen || 0);
  const adjLine = adj ? `・調整 ${jiYen(adj)}${r.adjust_note ? '（' + r.adjust_note + '）' : ''}\n` : '';
  return `${r.guardian ? r.guardian + '様\n' : ''}レオ（${gl('name:leo_contact','担当')}）です。${m}月分の実費のご案内です。\n\n${name}さん\n・利用料 ${jiYen(r.burden || 0)}\n・お昼代 ${jiYen(r.lunch)}\n・おやつ代 ${jiYen(r.snack)}\n${adjLine}・合計 ${jiYen(jiAmt(r))}\n\nお支払いはこちらからお願いします。\n${link}\n\nよろしくお願いします。\nレオ ${gl('name:leo_contact','')}`;
}
// 計算した利用料を読み込む。11月分（共生型）以降だけ。読めないときは理由を JI_CALC_ERR に入れて空を返す（画面は手入力のまま使える）
function jiDemoCalc() {
  return { '児童A': { state: 'ok', amount: 4600, group: 'A', cost: 76384, ref: 4600, source: '上限管理（レオが管理）・結果票 第1版のレオの管理後', note: '' },
           '児童B': { state: 'wait', amount: null, group: 'B', cost: 30000, ref: 3000, source: '', note: '結果票待ち（他の事業所が管理する人です）' },
           '児童C': { state: 'ok', amount: 0, group: 'mushouka', cost: 20000, ref: 2000, source: '無償化（利用料は0円）', note: '' },
           '児童D': { state: 'ok', amount: 2418, group: 'none', cost: 24180, ref: 2418, source: '上限管理なし・総費用額24,180円の1割（2,418円）と上限37,200円の小さいほう', note: '' } };
}
async function jiCalcLoad(ym) {
  JI_CALC_ERR = '';
  if (DEMO) return jiDemoCalc();
  const J = window.JGU, S = window.leoJoganSend, B = window.JippiBurden;
  if (!J || !S || !B) { JI_CALC_ERR = '計算の部品が読み込めませんでした。画面を読み込み直してください。'; return {}; }
  if (ym < J.KYOSEI_FROM) { JI_CALC_ERR = `${J.KYOSEI_FROM.replace('-', '年')}月分より前は、自動計算の対象外です（利用料は手で入れてください）。`; return {}; }
  try {
    const [children, kanri, results, kmonth, costs] = await Promise.all([
      sb('leo_children?select=name,cap_monthly,mushouka'),
      sb('leo_jg_kanri?select=child,pattern,active'),
      sb(`leo_jg_result?ym=eq.${ym}&is_test=eq.false&select=child,version,provisional,is_test,lines`),
      sb(`leo_jg_kanri_month?ym=eq.${ym}&select=child,leo_burden`),
      S.leoCostsForMonth(ym)]);
    return B.compute({ children, kanri, results, kmonth, costs });
  } catch (e) { JI_CALC_ERR = '利用料を計算できませんでした：' + (e && e.message || e); return {}; }
}
// 利用料の欄の下に出す短い表示（細い欄なので金額だけ）と、行の下に出す詳しい説明（根拠・手入力との違い）
function jiCalcMini(r) {
  const c = JI_CALC[r.child]; if (!c) return '';
  return c.state === 'ok' ? `<br><small style="color:#666;font-size:13px">計算 ${jiYen(c.amount)}</small>` : '<br><small style="color:#b00;font-size:13px">計算なし</small>';
}
function jiCalcHtml(r, i) {
  const c = JI_CALC[r.child]; if (!c) return JI_CALC_ERR ? '' : '<small style="color:#888">この月のレオの利用記録がありません</small>';
  const mk = c.note ? ` <span style="color:#b00">${esc(c.note)}</span>` : '';
  const cost = c.cost != null ? `総費用額 ${jiYen(c.cost)}` : '';
  if (c.state !== 'ok') return `<small style="font-size:13px"><b>利用料の計算：</b>入れられません。${mk}${c.ref != null ? ` <span style="color:#888">（参考：管理なしなら ${jiYen(c.ref)}・${cost}）</span>` : ''}</small>`;
  const cur = Number(r.burden || 0), same = cur === c.amount;
  let st;
  if (r.burden_manual) st = same ? '<span style="color:#080">✔ 手で入れた額が計算と同じです</span>' : `<span style="color:#b00">⚠ 手で入れた額（${jiYen(cur)}）が計算（${jiYen(c.amount)}）と違います</span> <button onclick="jiUseCalc(${i})">計算した額にする</button>`;
  else st = same ? '<span style="color:#080">✔ 入っています</span>' : '<span style="color:#c60">まだ入っていません（上のボタンで入れます）</span>';
  return `<small style="font-size:13px"><b>利用料の計算：${jiYen(c.amount)}</b>（${esc(c.source)}${cost && c.group === 'none' ? '' : '・' + cost}）　${st}${mk}</small>`;
}
// この月にレオを使ったのに実費の行がない児童（ボタンで行を作る）
const jiNewList = () => Object.keys(JI_CALC).filter(n => !JI_ROWS.some(r => r.child === n)).map(n => [n, JI_CALC[n]]).filter(([, c]) => c.state !== 'ok' || c.amount > 0);
function jiNewHtml() {
  const l = jiNewList(); if (!l.length) return '';
  return `<p style="margin:12px 0 4px"><b>利用料だけの児童（実費の行がまだありません）</b></p>
    <table class="tbl" style="border-collapse:collapse"><tr><th>児童</th><th>計算した利用料</th><th>根拠・メモ</th></tr>
    ${l.map(([n, c]) => `<tr style="border-top:1px solid #ddd"><td>${esc(n)}</td><td>${c.state === 'ok' ? `<b>${jiYen(c.amount)}</b>` : '—'}</td><td><small>${c.state === 'ok' ? esc(c.source) : ''}${c.note ? `<span style="color:#b00">${c.state === 'ok' ? '<br>' : ''}${esc(c.note)}</span>` : ''}</small></td></tr>`).join('')}</table>`;
}
// ボタンで何が起きるか（画面と確認に出す）。手で入れた行・結果票待ち・要確認の児童には何もしない
function jiFillPlan() {
  const upd = [], add = [], manual = [], hold = [];
  JI_ROWS.forEach((r, i) => {
    const c = JI_CALC[r.child]; if (!c) return;
    if (c.state !== 'ok') { hold.push(r.child); return; }
    if (r.burden_manual) { if (Number(r.burden || 0) !== c.amount) manual.push(r.child); return; }
    if (Number(r.burden || 0) !== c.amount) upd.push({ i, c });
  });
  jiNewList().forEach(([n, c]) => { if (c.state === 'ok') add.push({ n, c }); else hold.push(n); });
  return { upd, add, manual, hold };
}
// 利用料に計算した額を入れる（手で入れた行・結果票待ち・要確認の児童には何もしない）。戻り値 {filled:[{child,from,to}], err}
async function jiApplyFill(p) {
  const filled = []; let err = '';
  for (const u of p.upd) {
    const r = JI_ROWS[u.i], from = Number(r.burden || 0), body = { burden: u.c.amount, burden_source: u.c.source, burden_manual: false };
    if (DEMO) { Object.assign(r, body); filled.push({ child: r.child, from, to: u.c.amount }); continue; }
    try { await sb(`leo_jippi?ym=eq.${r.ym}&child=eq.${encodeURIComponent(r.child)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(body) }); Object.assign(r, body); filled.push({ child: r.child, from, to: u.c.amount }); }
    catch (e) { err = e.message; break; }
  }
  if (!err && p.add.length) {
    const rows = p.add.map(a => ({ ym: JI_MONTH, child: a.n, lunch: 0, snack: 0, burden: a.c.amount, burden_source: a.c.source, burden_manual: false }));
    try {
      if (!DEMO) await sb('leo_jippi?on_conflict=ym,child', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(rows) });
      p.add.forEach(a => filled.push({ child: a.n, from: null, to: a.c.amount }));
    } catch (e) { err = e.message; }
  }
  return { filled, err };
}
window.jiUseCalc = async i => {
  const r = JI_ROWS[i], c = JI_CALC[r.child]; if (!c || c.state !== 'ok') return;
  if (!(await jiPatch(i, { burden: c.amount, burden_source: c.source, burden_manual: false }))) return;
  jiSay('計算した額にしました。'); renderLeoView('jippi');
};

// ===== 「上限額管理結果を反映」（2026-12-29 ポータル完結化） =====
// 押したその場でポータル内のデータだけで結果票づくり（jguAutoResults）と利用料入力（JippiBurden.compute → jiApplyFill）を行う。
// メールは読まない・bot/Webhookは呼ばない。記録として leo_jippi_intake_record で完了行だけ残す。
let JI_REQ = null;       // この月のいちばん新しい反映記録
let JI_OPEN = {};        // 詳細を開いている児童
let JI_READY = {};       // 児童名 → コピーできなかった文面
let JI_DAYSOPEN = {};    // 日別の明細を開いている児童
let JI_STAGE = '';       // 'screen'＝結果票と利用料を入れている最中
const jiHm = t => t ? new Date(t).toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' }) : '';
async function jiReqLoad(ym, id) {
  if (DEMO) return JI_REQ && JI_REQ.ym === ym ? JI_REQ : null;
  try {
    const q = id ? `id=eq.${id}` : `ym=eq.${ym}&is_test=eq.false&order=id.desc&limit=1`;
    const r = await sb(`leo_jippi_intake_req?${q}&select=id,ym,status,kicked,created_at,started_at,finished_at,result,result_text,screen_claimed_at,screen_result`);
    return (r && r[0]) || null;
  } catch (e) { return null; }
}
function jiPollStop() {}
function jiActionHref(ym, act) {
  if (!act) return '';
  if (act.type === 'proxy' && act.officeId) return `#leo/jogan_uke?ym=${ym}&proxy=${act.officeId}`;
  if (act.type === 'kanri_b' && act.child) return `#leo/jogan_uke?ym=${ym}&receive=${encodeURIComponent(act.child)}`;
  if (act.type === 'uke' && act.child) return `#leo/jogan_uke?ym=${ym}&child=${encodeURIComponent(act.child)}`;
  return `#leo/jogan_uke?ym=${ym}`;
}
window.jiReflect = async () => {
  if (JI_BUSY || JI_STAGE) return;
  const ym = JI_MONTH, m = +ym.slice(5);
  if (DEMO) {
    JI_REQ = {
      id: 1, ym, status: '完了', kicked: false, finished_at: new Date().toISOString(),
      screen_result: {
        made: [{ child: '森 ゆうと', version: 1, kind: 3 }],
        filled: [
          { child: '森 ゆうと', from: 0, to: 2290 },
          { child: '藤田 そう', from: 0, to: 2418 },
          { child: '山口 はな', from: 0, to: 0 },
          { child: '大野 りく', from: 0, to: 0 }
        ],
        missing: [
          { child: '北川 みお', tag: '一覧表がまだ', cls: 't-no', reason: `ひだまり学園（保育所等訪問支援 2450200102）の${m}月分の総費用額がまだ入っていません`, act: { type: 'proxy', officeId: 102, label: '代理入力を開く ›' } },
          { child: '青木 はる', tag: '一覧表がまだ', cls: 't-no', reason: `ひだまり学園（保育所等訪問支援 2450200102）の${m}月分の総費用額がまだ入っていません`, act: { type: 'proxy', officeId: 102, label: '代理入力を開く ›' } },
          { child: '佐々木 いつき', tag: '結果票がまだ', cls: 't-w', reason: '他の事業所が管理している子です。届いた結果票の「管理結果」と「レオの負担額」を入れてください', act: { type: 'kanri_b', child: '佐々木 いつき', label: '結果票を入れる ›' } }
        ],
        check: [],
        manual: [],
        err: ''
      }
    };
    JI_MSG = '';
    renderLeoView('jippi');
    return;
  }
  if (!confirm(`${m}月分の上限額管理結果を反映します。\n\nポータルに入っているデータだけで、結果票の作成と利用料の入力を行います（メールは読みません）。\nメールの送信や保護者への連絡はしません。手で直した利用料は変えません。\n\nよいですか？`)) return;
  JI_STAGE = 'screen'; JI_BUSY = true; JI_MSG = '';
  renderLeoView('jippi');
  const out = { made: [], filled: [], missing: [], check: [], manual: [], err: '' };
  try {
    if (window.jguAutoResults) {
      try {
        const a = await window.jguAutoResults(ym);
        out.made = a.made || [];
        (a.missing || []).forEach(x => out.missing.push(x));
        (a.skip || []).forEach(s => out.check.push({ child: s.child, reason: '結果票を作れません：' + s.reason }));
      } catch (e) { out.err = '結果票を作れませんでした：' + e.message; }
    } else out.err = '結果票の部品が読み込めませんでした。';
    JI_ROWS = await sb(`leo_jippi?ym=eq.${ym}&order=child`);
    if (window.leoJoganSend && window.leoJoganSend.leoCostsForMonth) await window.leoJoganSend.leoCostsForMonth(ym, true);
    JI_CALC = await jiCalcLoad(ym);
    if (JI_CALC_ERR) out.err = (out.err ? out.err + '／' : '') + JI_CALC_ERR;
    const p = jiFillPlan(), f = await jiApplyFill(p);
    out.filled = f.filled;
    if (f.err) out.err = (out.err ? out.err + '／' : '') + '利用料を入れる途中で止まりました：' + f.err;
    out.manual = p.manual;
    p.hold.forEach(n => {
      const c = JI_CALC[n] || {};
      const reason = String(c.note || '利用料を計算できません').replace(/^⚠\s*/, '');
      if (!out.check.some(x => x.child === n)) out.check.push({ child: n, reason });
      if (!out.missing.some(x => x.child === n)) {
        if (c.group === 'B') {
          out.missing.push({ child: n, tag: '結果票がまだ', cls: 't-w', reason: '他の事業所が管理している子です。届いた結果票の「管理結果」と「レオの負担額」を入れてください', act: { type: 'kanri_b', child: n, label: '結果票を入れる ›' } });
        } else {
          out.missing.push({ child: n, tag: '記録に欠け', cls: 't-w', reason, act: null });
        }
      }
    });
    let rec = null;
    try { rec = await sb('rpc/leo_jippi_intake_record', { method: 'POST', body: JSON.stringify({ p_ym: ym, p_result: out }) }); } catch (e) { /* 記録失敗でも画面は手元の結果で出す */ }
    JI_REQ = rec || { id: 0, ym, status: '完了', kicked: false, finished_at: new Date().toISOString(), screen_result: out };
  } catch (e) {
    out.err = (out.err ? out.err + '／' : '') + e.message;
    JI_REQ = { id: 0, ym, status: '完了', kicked: false, finished_at: new Date().toISOString(), screen_result: out };
  } finally {
    JI_STAGE = ''; JI_BUSY = false;
  }
  renderLeoView('jippi');
};
window.jiToggle = child => {
  JI_OPEN[child] = !JI_OPEN[child];
  document.querySelectorAll('[data-jxc]').forEach(el => { if (el.dataset.jxc === child) el.classList.toggle('open', !!JI_OPEN[child]); });
};
window.jiHelp = () => { const b = $('jxhelp'); if (b) b.hidden = !b.hidden; };

const JX_CSS = `
#view .jx, #view .jx *{box-sizing:border-box}
#view .jx{--g:#2e6b4f;--ink:#2b2f2c;--sub:#6b756e;--line:#e3e0d4;color:var(--ink);font-size:16px;line-height:1.5}
#view .jx h3.jx-title{display:flex;align-items:center;gap:10px;margin:18px 0 10px}
#view .jx .jx-month{display:flex;align-items:center;gap:10px;margin:6px 0 16px}
#view .jx .jx-month button{width:auto;min-height:0;margin:0;padding:7px 14px;font-size:15px;border-radius:8px;font-weight:700}
#view .jx .jx-month b{font-size:19px}
#view .jx .jx-steps{display:flex;flex-direction:column;gap:10px}
#view .jx .jx-row1{display:flex;align-items:center;gap:18px;background:#fff;border:2px solid var(--g);border-radius:14px;padding:12px 14px}
#view .jx .jx-row1 button{flex:1;margin:0}
#view .jx .jx-row2{display:flex;gap:10px}
#view .jx .jx-step{flex:1;display:flex;flex-direction:row;align-items:center;justify-content:flex-start;gap:12px;padding:0 4px}
#view .jx .jx-step button{flex:none;margin:0;min-width:0}
#view .jx .jx-lab{display:flex;align-items:center;gap:8px;font-weight:700;font-size:16px;color:var(--sub);white-space:nowrap;flex:none}
#view .jx .jx-row1 .jx-lab{color:var(--g);font-size:18px}
#view .jx .jx-n{display:inline-flex;align-items:center;justify-content:center;width:1.7em;height:1.7em;border-radius:50%;background:#e6ece8;color:var(--g);font-weight:700;font-size:15px;flex:none}
#view .jx .jx-row1 .jx-n{background:var(--g);color:#fff}
#view .jx .jx-step button, #view .jx .jx-row1 button{border-radius:10px!important;font-weight:700;min-height:0!important;white-space:nowrap;width:auto}
#view .jx button.b1{background:var(--g)!important;color:#fff!important;border:0!important;padding:16px 12px;font-size:22px}
#view .jx button.b2{background:#fff!important;color:var(--g)!important;border:2px solid var(--g)!important;box-shadow:none!important;padding:11px 12px;font-size:18px}
#view .jx button.b3{background:#fff!important;color:#55605a!important;border:1.5px solid #b9c2bc!important;box-shadow:none!important;padding:10px 12px;font-size:16px;font-weight:600}
#view .jx button.jx-help{margin-left:auto;width:auto;min-height:0;padding:4px 12px;font-size:14px;border-radius:999px;background:var(--g)!important;color:#fff!important;border:1.5px solid var(--g);font-weight:700}
#view .jx button:disabled{opacity:.55}
/* 詳細欄（見本 jippi_detail_mock に合わせる）：ボタン1つ・送信済み・日別の明細・利用料を手で直す */
#view .jx .jx-det2{margin:2px 0 4px;display:flex;flex-direction:column;gap:12px;text-align:left;white-space:normal}
#view .jx .jx-act{display:flex;flex-wrap:wrap;align-items:center;gap:10px 20px}
#view .jx button.dbtn{background:var(--g)!important;color:#fff!important;border:0!important;border-radius:10px!important;font-weight:700;padding:12px 18px;font-size:19px;margin:0;width:auto;min-height:0;white-space:nowrap}
#view .jx .jx-chk{color:var(--g);font-weight:700;font-size:16px;text-decoration:underline;white-space:nowrap}
#view .jx .jx-sent{display:inline-flex;align-items:center;gap:10px;font-size:18px;font-weight:600;white-space:nowrap;width:max-content}
#view .jx .jx-sent input{width:1.3em;height:1.3em;margin:0}
#view .jx .jx-det2 details.ji-days summary{font-size:16px}
#view .jx .jx-manual{font-size:14px;color:#8b948e;display:flex;align-items:center;gap:8px;white-space:nowrap}
#view .jx .jx-det2 .jx-manual input{width:5.5em;font-size:14px;padding:3px 6px;border:1px solid #d6dbd7;border-radius:6px;color:#8b948e;background:#fafaf8;margin:0;min-height:0;text-align:right}
#view .jx .jx-det2 textarea.jx-ready{width:100%;max-width:560px;font-size:14px;line-height:1.5;padding:8px;border:1px solid #d6dbd7;border-radius:8px;background:#fff;margin:0;white-space:pre;resize:vertical}
#view .jx table.jx-t tr.jx-detrow td{padding:12px 18px 14px 48px}
#view .jx table.jx-t tr.jx-tr.open td{background:#f4f1e6}
#view .jx .jx-card.open{padding-bottom:12px}
#view .jx .jx-card .jx-det2{margin-top:10px;border-top:1px solid #eeeae0;padding-top:10px}
#view .jx .jx-card button.dbtn{width:100%;font-size:17px;padding:13px 10px}
#view .jx .jx-card .jx-act{flex-direction:column;align-items:stretch;gap:8px}
#view .jx .jx-card .jx-chk{text-align:center}
#view .jx .jx-row2 .jx-step.wide{flex:2}
@media (min-width:900px){
 #view .jx button.dbtn{font-size:24px;padding:14px 24px}
 #view .jx .jx-chk{font-size:21px}
 #view .jx .jx-sent{font-size:23px}
 #view .jx .jx-det2 details.ji-days summary{font-size:21px}
 #view .jx .jx-manual, #view .jx .jx-det2 .jx-manual input{font-size:18px}
}
@media (max-width:600px){ #view .jx .jx-row2 .jx-step.wide{flex:none} }
#view .jx .jx-sub{font-size:13px;color:var(--sub);margin:0}
#view .jx .jx-helpbox{margin:0 0 12px;padding:10px 14px;border-radius:10px;background:#fff;border:1px solid var(--line);font-size:14px;color:#4d5a52}
#view .jx .jx-helpbox p{margin:4px 0}
#view .jx .jx-panel{margin:14px 0 0;border-radius:12px;padding:12px 16px;background:#f3f8f4;border:1px solid #cfe0d4}
#view .jx .jx-panel.busy{background:#eef4fb;border-color:#c3d4ea}
#view .jx .jx-panel.ng{background:#fff6e3;border-color:#ecc978}
#view .jx .jx-panel p{margin:3px 0}
#view .jx .jx-panel .t{font-weight:700;font-size:17px}
#view .jx .jx-panel .t span{font-weight:400;font-size:14px;color:var(--sub)}
#view .jx .jx-panel .k{color:var(--sub);font-weight:700;margin-right:.4em}
#view .jx .jxspin{display:inline-block;width:1em;height:1em;border:3px solid #9db8dc;border-top-color:#2b5d9e;border-radius:50%;vertical-align:-2px;margin-right:6px;animation:jxspin 1s linear infinite}
@keyframes jxspin{to{transform:rotate(360deg)}}
#view .jx .jx-panel.warn{border-left:5px solid #e07a22;background:#fffdf8}
#view .jx .jx-miss{margin:8px 0 4px;border-top:1px solid #e8e2d4}
#view .jx .jx-mrow{display:grid;grid-template-columns:minmax(90px,130px) auto 1fr auto;gap:8px 12px;align-items:center;padding:10px 0;border-bottom:1px solid #eeeae0;font-size:15px}
#view .jx .jx-mtag{font-size:12px;font-weight:700;padding:3px 9px;border-radius:999px;white-space:nowrap;display:inline-block}
#view .jx .jx-mtag.t-no{background:#f8dcd6;color:#a3301c}
#view .jx .jx-mtag.t-w{background:#fff0c2;color:#7a5b00}
#view .jx a.jx-actbtn{display:inline-flex;align-items:center;justify-content:center;padding:7px 14px;border:1.5px solid var(--g);border-radius:8px;color:var(--g);font-weight:700;font-size:14px;text-decoration:none;background:#fff;white-space:nowrap}
#view .jx a.jx-actbtn:hover{background:#eef6f0}
@media (max-width:700px){#view .jx .jx-mrow{grid-template-columns:1fr;gap:4px}#view .jx a.jx-actbtn{width:100%}}
#view .jx .jx-msg{margin:10px 0 0;font-size:14px;color:#4d5a52}
#view .jx .jx-msg:empty{display:none}
#view .jx .jx-sum{display:flex;flex-wrap:wrap;gap:6px 18px;align-items:baseline;margin:18px 0 8px;font-size:16px}
#view .jx .jx-sum b{font-size:19px}
#view .jx table.jx-t{width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden;font-size:16px;box-shadow:0 1px 3px #0001}
#view .jx table.jx-t th{background:#eef2ea;font-size:14px;color:#4d5a52;font-weight:700;white-space:nowrap;padding:10px 12px;text-align:right;border-bottom:1px solid var(--line)}
#view .jx table.jx-t th.l, #view .jx table.jx-t td.l{text-align:left}
#view .jx table.jx-t td{padding:11px 12px;border-bottom:1px solid #eeeae0;text-align:right;white-space:nowrap;vertical-align:middle;background:#fff}
#view .jx table.jx-t tr.jx-tr{cursor:pointer}
#view .jx table.jx-t td.nm{font-weight:700;font-size:17px}
#view .jx table.jx-t td.tot{font-weight:700}
#view .jx table.jx-t th.pay, #view .jx table.jx-t td.pay{text-align:center;padding-left:6px;padding-right:8px}
#view .jx .jx-paid{display:inline-flex;flex-direction:column;align-items:center;line-height:1.15;color:#1e8a4c;white-space:nowrap}
#view .jx .jx-paid b{font-weight:700;font-size:15px}
#view .jx .jx-paid small{font-size:11.5px;color:#4f9a6d;font-weight:600}
#view .jx .jx-nopay{color:#c3c7c1}
#view .jx .jx-card .jx-r1 .pay{flex:none;min-width:2.6em;text-align:center;display:inline-flex;justify-content:center}
@media (max-width:700px) and (min-width:600px){
 #view .jx table.jx-t th, #view .jx table.jx-t td{padding-left:6px;padding-right:6px}
 #view .jx table.jx-t td{font-size:15px}
 #view .jx table.jx-t td.nm{font-size:16px}
 #view .jx .jx-car{margin-right:3px}
}
#view .jx table.jx-t tr.pending td{color:#8a8f8b;background:#faf9f5}
#view .jx table.jx-t tr.jx-detrow{display:none}
#view .jx table.jx-t tr.jx-detrow.open{display:table-row}
#view .jx table.jx-t tr.jx-detrow td{text-align:left;white-space:normal;background:#fbfaf6;padding:10px 14px}
#view .jx .jx-car{color:#9aa39d;margin-right:6px;font-weight:400;display:inline-block;transition:transform .15s}
#view .jx .open .jx-car, #view .jx tr.open .jx-car{transform:rotate(90deg)}
#view .jx .nw{white-space:nowrap}
#view .jx .jx-hint{font-size:13px;color:var(--sub);margin:8px 2px 0}
#view .jx .jx-cards{display:flex;flex-direction:column;gap:8px}
#view .jx .jx-card{background:#fff;border-radius:12px;padding:10px 12px;box-shadow:0 1px 3px #0001}
#view .jx .jx-card.pending{background:#faf9f5}
#view .jx .jx-card .jx-head{cursor:pointer}
#view .jx .jx-r1{display:flex;justify-content:space-between;align-items:center;gap:8px}
#view .jx .jx-r1 .nm{font-weight:700;font-size:17px;white-space:nowrap}
#view .jx .jx-r1 .tot{font-weight:700;font-size:18px;white-space:nowrap;margin-left:auto}
#view .jx .jx-r2{display:flex;justify-content:space-between;gap:8px;color:var(--sub);font-size:13.5px;margin-top:2px;white-space:nowrap}
#view .jx .jx-card .jx-det{display:none;margin-top:8px;border-top:1px solid #eeeae0;padding-top:8px}
#view .jx .jx-card.open .jx-det{display:block}
#view .jx .jx-det{font-size:15px}
#view .jx .jx-det p{margin:5px 0}
#view .jx .jx-det input[type=text], #view .jx .jx-det input:not([type]){font-size:16px;padding:6px 8px;border:1px solid #b9c2bc;border-radius:8px;min-height:0;margin:0 4px}
#view .jx .jx-det button{width:auto;min-height:0;margin:0 4px;padding:6px 12px;font-size:15px;border-radius:8px}
#view .jx .jx-det .jx-g{display:flex;flex-wrap:wrap;gap:4px 18px;align-items:center}
#view .jx .jx-det label{white-space:nowrap}
@media (max-width:600px){
 #view .jx .jx-row1{flex-direction:column;align-items:stretch;gap:8px}
 #view .jx .jx-row2{flex-direction:column}
 #view .jx button.b1{font-size:16px;padding:15px 6px}
 #view .jx .jx-det input:not([type]){max-width:100%}
}
@media (min-width:900px){
 #view .jx{font-size:30px}
 #view .jx button.jx-help{font-size:28px;padding:8px 20px}
 #view .jx .jx-month button{font-size:30px;padding:10px 18px}
 #view .jx .jx-month b{font-size:32px}
 #view .jx .jx-lab{font-size:30px}
 #view .jx .jx-row1 .jx-lab{font-size:32px}
 #view .jx .jx-n{font-size:26px}
 #view .jx button.b1{font-size:30px;padding:18px 16px}
 #view .jx button.b2{font-size:32px;padding:14px 22px}
 #view .jx button.b3{font-size:30px;padding:12px 20px}
 #view .jx .jx-panel{font-size:30px;padding:16px 22px}
 #view .jx .jx-panel .t{font-size:32px}
 #view .jx .jx-panel .t span{font-size:26px}
 #view .jx .jx-sub, #view .jx .jx-hint, #view .jx .jx-msg{font-size:24px}
 #view .jx .jx-helpbox{font-size:26px}
 #view .jx .jx-sum{font-size:30px}
 #view .jx .jx-sum b{font-size:32px}
 #view .jx table.jx-t{font-size:32px}
 #view .jx table.jx-t th{font-size:28px;padding:12px 18px}
 #view .jx table.jx-t td{padding:14px 18px}
 #view .jx table.jx-t td.nm{font-size:32px}
 #view .jx .jx-paid b{font-size:30px}
 #view .jx .jx-paid small{font-size:22px}
 #view .jx .jx-det{font-size:26px}
 #view .jx .jx-det small{font-size:22px!important}
 #view .jx .jx-det input:not([type]){font-size:26px;padding:8px 10px}
 #view .jx .jx-det button{font-size:26px;padding:8px 16px}
 #view .jx .jx-det input[type=checkbox]{width:26px;height:26px}
}`;
function jxCss() { if ($('jx_css')) return; const s = document.createElement('style'); s.id = 'jx_css'; s.textContent = JX_CSS; document.head.appendChild(s); }
const jiFood = r => { const a = []; if (Number(r.lunch)) a.push('お昼 ' + jiYen(r.lunch)); if (Number(r.snack)) a.push('おやつ ' + jiYen(r.snack)); return a.length ? a.join('・') : '―'; };
// 詳細（名前を押すと開く）：ボタン1つ（リンクを作る／作り直す＋文面をコピー）・送信済み・日別の明細・利用料を手で直す
function jiDetailHtml(r, i, days) {
  let d = jiDaysHtml(days, r.lunch, r.snack);
  if (d && JI_DAYSOPEN[r.child]) d = d.replace('<details class="ji-days"', '<details class="ji-days" open');
  const ok = jiLinkOk(r), ready = JI_READY[r.child], zero = !(jiAmt(r) > 0);
  const label = ready ? 'もう一度押すとコピー' : ok ? '文面をコピー' : jiStale(r) ? 'リンクを作り直して文面をコピー' : 'リンクを作って文面をコピー';
  return `<div class="jx-det jx-det2">
    <div class="jx-act"><button class="dbtn" onclick="jiLinkCopy(${i})"${!ok && zero && !ready ? ' disabled title="0円はリンクを作りません"' : ''}>${label}</button>${ok ? `<a class="jx-chk" href="${esc(r.pay_link)}" target="_blank" rel="noopener">リンクを開いて確認 ↗</a>` : ''}</div>
    ${ready ? `<textarea class="jx-ready" readonly rows="9" onclick="this.select()">${esc(ready.text)}</textarea>` : ''}
    <label class="jx-sent"><input type="checkbox" ${r.sent ? 'checked' : ''} onchange="jiSent(${i},this.checked)"> 送信済み${r.sent && r.sent_at ? `（${esc(r.sent_at.slice(5, 10))}）` : ''}</label>
    ${d}
    <label class="jx-manual">利用料を手で直す <input id="jb${i}" inputmode="numeric" autocomplete="off" value="${Number(r.burden) || 0}" onchange="jiBurden(${i})"> 円</label></div>`;
}
function jiPendingDetail(n, c) {
  return `<div class="jx-det"><p><small>${c.state === 'ok' ? `計算した利用料 ${jiYen(c.amount)}（${esc(c.source)}）` : esc(String(c.note || '利用料を計算できません').replace(/^⚠\s*/, ''))}</small></p>
    <p><small>この月の実費の行がまだありません。「上限額管理結果を反映」で利用料が入ると行ができます。</small></p></div>`;
}
function jiPanelHtml(m) {
  const q = JI_REQ;
  if (JI_STAGE === 'screen') return `<div class="jx-panel busy"><p class="t"><span class="jxspin"></span>反映中</p><p id="jxbusy">ポータルのデータから結果票と利用料を入れています…</p></div>`;
  if (!q || !q.screen_result) return '';
  const s = q.screen_result;
  const nm = n => `<span class="nw">${esc(n)}</span>`;
  const missing = Array.isArray(s.missing) ? s.missing : (s.check || []).map(x => ({ child: x.child || '', tag: '確認が必要', cls: 't-w', reason: x.reason || '', act: null }));
  const L = [];
  if ((s.made || []).length) L.push(`<p><span class="k">結果票を作った</span>${s.made.map(x => `${nm(x.child)}（結果${x.kind || ''}${x.version > 1 ? `・第${x.version}版` : ''}）`).join('、')}</p>`);
  L.push(`<p><span class="k">利用料を入れた（${(s.filled || []).length}人）</span>${(s.filled || []).length ? s.filled.map(f => `<span class="nw">${esc(String(f.child).replace(/\s/g, ''))} ${jiYen(f.to)}${Number(f.to) === 0 ? '（無償化等）' : ''}</span>`).join('、') : '変わった人はいません'}</p>`);
  if (missing.length) {
    const mRows = missing.map(x => {
      const href = x.act ? jiActionHref(q.ym || JI_MONTH, x.act) : '';
      return `<div class="jx-mrow"><div><b>${esc(x.child)}</b></div><div><span class="jx-mtag ${esc(x.cls || 't-w')}">${esc(x.tag || '確認が必要')}</span></div><div>${esc(x.reason || '')}</div><div>${href ? `<a class="jx-actbtn" href="${esc(href)}">${esc(x.act.label || '入力画面を開く ›')}</a>` : ''}</div></div>`;
    }).join('');
    L.push(`<p style="margin-top:8px"><span class="k">足りないもの（${missing.length}件）</span><small>入れたら、もう一度「上限額管理結果を反映」を押してください。</small></p><div class="jx-miss">${mRows}</div>`);
  }
  L.push(`<p><span class="k">手で入れた額のまま</span>${(s.manual || []).length ? s.manual.map(nm).join('・') + '<small>（計算と違います。詳細で確かめてください）</small>' : 'なし'}</p>`);
  if (s.err) L.push(`<p style="color:#9a3412">${esc(s.err)}</p>`);
  const title = missing.length ? '反映しました（一部は足りないものがあります）' : '✓ 反映が終わりました';
  return `<div class="jx-panel${missing.length ? ' warn' : ''}"><p class="t">${title}　<span>${m}月分・${jiHm(q.finished_at || q.screen_claimed_at || q.created_at)}</span></p>${L.join('')}
    ${missing.length ? '' : '<p class="jx-sub" style="margin-top:6px">次は 2「全員の支払いリンクを作る」を押してください。</p>'}</div>`;
}
LEO_VIEWS.jippi = async function () {
  if (!DEMO && (typeof canSeikyu === 'function' ? !canSeikyu() : !canManage())) return '<p>この画面は児発管・管理者・事務・請求担当の方だけが使えます。</p>';
  jxCss(); jiPollStop();
  JI_ROWS = DEMO ? jiDemoRows() : await sb(`leo_jippi?ym=eq.${JI_MONTH}&order=child`);
  const days = jiDaysBy(JI_ROWS.length ? await jiDaysFor(JI_MONTH) : []);
  JI_CALC = await jiCalcLoad(JI_MONTH);
  if (!JI_STAGE && (!JI_REQ || JI_REQ.ym !== JI_MONTH || !JI_REQ.screen_result)) JI_REQ = await jiReqLoad(JI_MONTH);
  const busy = !!JI_STAGE;
  const [y, m] = JI_MONTH.split('-').map(Number), sum = JI_ROWS.reduce((s, r) => s + jiAmt(r), 0), sent = JI_ROWS.filter(r => r.sent).length;
  const dis = busy ? ' disabled' : '', has = JI_ROWS.length > 0, sp = window.innerWidth < 600;
  const pend = jiNewList();
  const help = `<div class="jx-helpbox" id="jxhelp" hidden>
    <p><b>1 上限額管理結果を反映</b>：ポータルに入っているデータだけで、レオが管理する子の結果票を作り、全員の利用料を入れます（無償化は0円／上限管理はレオの管理後の額・届いた結果票のレオの負担額／管理なしは総費用額の1割と上限の小さいほう）。メールは読みません。足りないものは結果欄に名前・理由・入力画面へのボタンが出ます。手で直した利用料は変えません。メールの送信や保護者への連絡はしません。</p>
    <p><b>2 全員の支払いリンクを作る</b>：今の合計で Square の支払いリンクを作ります。金額が同じリンクは作り直しません。0円の人は作りません。</p>
    <p><b>3 入金を取り込む</b>：Square の完了した支払いを、一意に分かるときだけ支払済みにします。</p>
    <p>名前を押すと詳細が出ます。利用料は詳細で手で直せます（手で入れた額はボタンでも日誌でも上書きしません）。文面をコピーして、公式LINEで保護者に送ってください。ポータルからは送りません。お昼代は今日の日誌で食事が「あり」の日が1回300円、おやつ代はその日に入れた金額です。調整はお昼・おやつ・利用料とは別に差し引きます。</p></div>`;
  const steps = `<div class="jx-steps">
    <div class="jx-row1"><div class="jx-lab"><span class="jx-n">1</span>${busy ? '反映中' : '利用料を入れる'}</div><button class="b1" onclick="jiReflect()"${dis}>${busy ? '反映中…' : '上限額管理結果を反映'}</button></div>
    <p class="jx-hint" style="margin:2px 0 0">ポータルに入っているデータだけで、結果票と利用料を入れます。メールは読みません。足りないものは下に名前と理由が出ます。</p>
    <div class="jx-row2">
      <div class="jx-step wide"><div class="jx-lab"><span class="jx-n">2</span></div><button class="b2" onclick="jiMake()"${dis || (has ? '' : ' disabled')}>全員の支払いリンクを作る</button></div>
      <div class="jx-step"><div class="jx-lab"><span class="jx-n">3</span></div><button class="b3" onclick="jiSyncPays()"${dis || (has ? '' : ' disabled')}>入金を取り込む</button></div>
    </div></div>`;
  let list = '';
  if (!sp) {
    const tr = (r, i) => `<tr class="jx-tr${JI_OPEN[r.child] ? ' open' : ''}" data-jxc="${esc(r.child)}" onclick="jiToggle(this.dataset.jxc)"><td class="l nm"><span class="jx-car">▸</span>${esc(r.child)}</td><td>${jiYen(r.burden || 0)}</td><td>${jiFood(r)}</td><td class="tot">${jiYen(jiAmt(r))}</td><td class="pay">${jiPaidMark(r)}</td></tr>
      <tr class="jx-detrow${JI_OPEN[r.child] ? ' open' : ''}" data-jxc="${esc(r.child)}"><td colspan="5">${jiDetailHtml(r, i, days[r.child])}</td></tr>`;
    const tp = ([n, c]) => `<tr class="jx-tr pending${JI_OPEN[n] ? ' open' : ''}" data-jxc="${esc(n)}" onclick="jiToggle(this.dataset.jxc)"><td class="l nm"><span class="jx-car">▸</span>${esc(n)}</td><td>${c.state === 'ok' ? jiYen(c.amount) : '―'}</td><td>―</td><td class="tot">―</td><td class="pay"><span class="jx-nopay">—</span></td></tr>
      <tr class="jx-detrow${JI_OPEN[n] ? ' open' : ''}" data-jxc="${esc(n)}"><td colspan="5">${jiPendingDetail(n, c)}</td></tr>`;
    list = `<table class="jx-t"><thead><tr><th class="l">名前</th><th>利用料</th><th>お昼・おやつ</th><th>合計</th><th class="pay">支払</th></tr></thead><tbody>${JI_ROWS.map(tr).join('')}${pend.map(tp).join('')}</tbody></table>`;
  } else {
    const card = (r, i) => `<div class="jx-card${JI_OPEN[r.child] ? ' open' : ''}" data-jxc="${esc(r.child)}"><div class="jx-head" onclick="jiToggle(this.parentElement.dataset.jxc)"><div class="jx-r1"><span class="nm"><span class="jx-car">▸</span>${esc(r.child)}</span><span class="tot">${jiYen(jiAmt(r))}</span><span class="pay">${jiPaidMark(r)}</span></div>
      <div class="jx-r2"><span>利用料 ${jiYen(r.burden || 0)}　${jiFood(r) === '―' ? '' : jiFood(r)}</span></div></div>${jiDetailHtml(r, i, days[r.child])}</div>`;
    const cp = ([n, c]) => `<div class="jx-card pending${JI_OPEN[n] ? ' open' : ''}" data-jxc="${esc(n)}"><div class="jx-head" onclick="jiToggle(this.parentElement.dataset.jxc)"><div class="jx-r1"><span class="nm"><span class="jx-car">▸</span>${esc(n)}</span><span class="tot">―</span><span class="pay"><span class="jx-nopay">—</span></span></div>
      <div class="jx-r2"><span>利用料 ${c.state === 'ok' ? jiYen(c.amount) : '―'}</span></div></div>${jiPendingDetail(n, c)}</div>`;
    list = `<div class="jx-cards">${JI_ROWS.map(card).join('')}${pend.map(cp).join('')}</div>`;
  }
  return `<div class="jx">${demoNote()}
    <h3 class="jx-title">利用料実費請求<button class="jx-help" onclick="jiHelp()">？ 説明</button></h3>${help}
    <div class="jx-month"><button onclick="JI_MSG='';JI_OPEN={};JI_MONTH=jiMk(-1);renderLeoView('jippi')"${dis}>← 前の月</button><b>${y}年${m}月分</b><button onclick="JI_MSG='';JI_OPEN={};JI_MONTH=jiMk(1);renderLeoView('jippi')"${dis}>次の月 →</button></div>
    ${steps}${jiPanelHtml(m)}<p id="jmsg" class="jx-msg">${esc(JI_MSG)}</p>
    ${JI_ROWS.length || pend.length ? `<div class="jx-sum"><span><b>${JI_ROWS.length}人</b></span><span>合計 <b>${jiYen(sum)}</b></span><span>送信済み ${sent}/${JI_ROWS.length}</span><span>支払済み ${JI_ROWS.filter(r => r.paid_at).length}人</span></div>
    ${list}<p class="jx-hint">▸ 名前を押すと詳細が出ます。</p>` : '<p class="jx-sub" style="margin-top:14px">この月の実費データはまだありません。今日の日誌で食事・おやつを入れると、ここにたまります。</p>'}
  </div>`;
};
async function jiPatch(i, body) {
  const r = JI_ROWS[i];
  if (DEMO) { Object.assign(r, body); jiSay('見本モードなので保存しません。'); renderLeoView('jippi'); return false; }
  try { await sb(`leo_jippi?ym=eq.${r.ym}&child=eq.${encodeURIComponent(r.child)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(body) }); Object.assign(r, body); return true; }
  catch (e) { jiSay(e.message); return false; }
}
async function jiBurden(i) {
  const raw = $('jb' + i).value.trim().replace(/[,，円\s]/g, '');
  if (raw !== '' && !/^\d+$/.test(raw)) { jiSay('利用料は0以上の整数（円）で入れてください。'); return; }
  const n = raw === '' ? 0 : Number(raw);
  const total = Number(JI_ROWS[i].lunch) + Number(JI_ROWS[i].snack) + n + Number(JI_ROWS[i].adjust_yen || 0);
  if (total > 100000) { jiSay('合計が100000円を超えています。'); return; }
  if (!(await jiPatch(i, { burden: n, burden_manual: true, burden_source: null }))) return;
  // 合計が変わったら、そのままにせず Square のリンクも今の合計で作り直す（0円なら作らない）
  if (JI_ROWS[i].pay_link && jiStale(JI_ROWS[i]) && jiAmt(JI_ROWS[i]) > 0) { await jiMake(i, '保存しました。'); return; }
  jiSay('保存しました。'); renderLeoView('jippi');
}
async function jiLink(i) {
  const v = $('jl' + i).value.trim();
  if (v && !/^https:\/\//.test(v)) { jiSay('https:// で始まるリンクを入れてください。'); return; }
  const amt = jiAmt(JI_ROWS[i]);
  if (await jiPatch(i, { pay_link: v || null, pay_link_amount: v ? amt : null })) { jiSay('保存しました。'); renderLeoView('jippi'); }
}
async function jiSent(i, on) { const ok = await jiPatch(i, { sent: on, sent_at: on ? new Date().toISOString() : null }); if (ok) { jiSay('保存しました。'); renderLeoView('jippi'); } }
async function jiCopy(i) {
  try { await navigator.clipboard.writeText(jiText(JI_ROWS[i])); jiSay(`${JI_ROWS[i].child} さんの文面をコピーしました。公式LINEに貼って送ってください。`); }
  catch (e) { jiSay('コピーできませんでした。'); }
}
// 押した瞬間に（待たずに）コピーする。execCommand は古い方法だが、押した直後なら多くのブラウザで動く
function jiCopySync(text) {
  const ta = document.createElement('textarea');
  ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
  document.body.appendChild(ta);
  const sel = document.getSelection(), saved = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
  ta.select(); ta.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  ta.remove();
  if (saved && sel) { sel.removeAllRanges(); sel.addRange(saved); }
  return ok;
}
async function jiCopyAsync(text) { try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; } }
// 詳細のボタン1つ：リンクがなければ作る／古ければ作り直す（「この人のリンクを作る」と同じ jippi-checkout）→ そのリンクを入れた文面（jiText）をコピー
// リンク作成を待ったあとだとコピーを断るブラウザがあるので、その場合は文面を出して「もう一度押すとコピー」にする
async function jiLinkCopy(i) {
  const r0 = JI_ROWS[i]; if (!r0) return;
  const child = r0.child, name = String(child).replace(/\s/g, '');
  const done = `${name} さんの文面をコピーしました。公式LINEに貼って送ってください。`;
  const ready = JI_READY[child];
  if (ready) {
    if (jiCopySync(ready.text) || await jiCopyAsync(ready.text)) { delete JI_READY[child]; JI_MSG = done; }
    else JI_MSG = 'コピーできませんでした。下の文面を選んでコピーしてください。';
    renderLeoView('jippi'); return;
  }
  if (jiLinkOk(r0)) {
    const text = jiText(r0);
    if (jiCopySync(text) || await jiCopyAsync(text)) { JI_MSG = done; }
    else { JI_READY[child] = { text }; JI_MSG = 'コピーできませんでした。もう一度押すとコピーします。'; }
    renderLeoView('jippi'); return;
  }
  if (JI_BUSY) return;
  if (!(jiAmt(r0) > 0)) { jiSay('0円はリンクを作りません。'); return; }
  const redo = jiStale(r0);
  JI_BUSY = true;
  jiSay(redo ? '支払いリンクを作り直しています…' : '支払いリンクを作っています…');
  let err = '';
  try {
    if (DEMO) { r0.pay_link = 'https://square.link/u/demo'; r0.pay_link_amount = jiAmt(r0); }
    else {
      const res = await jiFn({ ym: JI_MONTH, child });
      const rows = await sb(`leo_jippi?ym=eq.${JI_MONTH}&order=child`);
      JI_ROWS = rows;
      const r1 = JI_ROWS.find(x => x.child === child);
      if (!r1 || !jiLinkOk(r1)) { const x = ((res && res.results) || []).find(y => y.child === child); err = (x && x.error) || jiSummary(res || {}); }
    }
  } catch (e) { err = e.message || '支払いリンクを作れませんでした'; }
  JI_BUSY = false;
  const r = JI_ROWS.find(x => x.child === child);
  if (err || !r || !jiLinkOk(r)) { JI_MSG = `支払いリンクを${redo ? '作り直せ' : '作れ'}ませんでした${err ? '：' + err : ''}。文面はコピーしていません。`; renderLeoView('jippi'); return; }
  const text = jiText(r);
  if (await jiCopyAsync(text)) { delete JI_READY[child]; JI_MSG = `支払いリンクを${redo ? '作り直し' : '作り'}ました。` + done; }
  else { JI_READY[child] = { text }; JI_MSG = `支払いリンクを${redo ? '作り直し' : '作り'}ました。コピーができませんでした。「もう一度押すとコピー」を押してください。`; }
  renderLeoView('jippi');
}
async function jiCall(name, body, retried) {
  if (DEMO) throw new Error('見本モードでは呼び出しません');
  let s = JSON.parse(localStorage.getItem('sess') || '{}');
  if (s.exp && s.exp < Date.now() + 30000 && !retried && await refreshSess()) s = JSON.parse(localStorage.getItem('sess') || '{}');
  const r = await fetch(C.supabaseUrl + '/functions/v1/' + name, {
    method: 'POST',
    headers: { apikey: C.supabaseKey, Authorization: 'Bearer ' + (s.token || ''), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (r.status === 401 && !retried && await refreshSess()) return jiCall(name, body, true);
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
  if (!r.ok) throw new Error((data && data.error) || ('できませんでした（' + r.status + '）'));
  return data || {};
}
async function jiFn(body, retried) { return jiCall('jippi-checkout', body, retried); }
async function jiSyncPays() {
  if (JI_BUSY) return;
  if (DEMO) { jiSay('見本モードなので Square にはつなぎません。'); return; }
  JI_BUSY = true;
  jiSay('入金を取り込んでいます…');
  try {
    const r = await jiCall('jippi-pay-sync', { ym: JI_MONTH });
    const p = [];
    if (r.updated) p.push('支払済みに ' + r.updated + '件');
    if (r.already) p.push('既に反映済み ' + r.already + '件');
    if (r.unpaid) p.push('未払い（特定できず） ' + r.unpaid + '件');
    if (r.ambiguous) p.push('特定できない入金 ' + r.ambiguous + '件');
    jiSay(p.join('、') || '新しく反映できる入金はありませんでした。');
  } catch (e) { jiSay(e.message); }
  try { await renderLeoView('jippi'); }
  finally { JI_BUSY = false; }
}
async function jiMake(i, prefix) {
  if (JI_BUSY) return;
  const rows = i == null ? JI_ROWS : (JI_ROWS[i] ? [JI_ROWS[i]] : []);
  if (!rows.length) { jiSay('この月の実費データはまだありません。'); return; }
  if (DEMO) {
    const res = { created: 0, unchanged: 0, zero: 0, failed: 0, missing: 0 };
    for (const r of rows) {
      const amt = jiAmt(r);
      if (!(amt > 0)) { res.zero++; continue; }
      if (r.pay_link && r.pay_link_amount === amt) { res.unchanged++; continue; }
      r.pay_link = 'https://square.link/u/demo';
      r.pay_link_amount = amt;
      res.created++;
    }
    jiSay(jiSummary(res) + '（見本なので Square には作りません）');
    renderLeoView('jippi');
    return;
  }
  JI_BUSY = true;
  jiSay('支払いリンクを作っています…');
  try {
    const body = { ym: JI_MONTH };
    if (i != null) body.child = rows[0].child;
    jiSay((prefix || '') + jiSummary(await jiFn(body)));
  } catch (e) { jiSay(e.message); }
  try { await renderLeoView('jippi'); }
  finally { JI_BUSY = false; }
}
