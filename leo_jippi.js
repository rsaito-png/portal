// レオ 利用料実費請求（#leo/jippi）：利用料・お昼代・おやつ代を児童ごとに。LINE文面をコピー→担当者が公式LINEで手動送信。保護者への自動送信はしない
// お昼・おやつ：今日の日誌（leo_meal_record）を保存すると、日別と月合計にたまる。昼食は「あり」の日が1回300円、おやつは「あり」のときの金額。利用料は「計算した利用料を入れる」ボタンで自動計算の値を入れる（規則は jippi_burden_lib.js。手で直した利用料は burden_manual で守り、上書きしない）。支払いリンクはこの画面から作る（Squareのトークンは Edge Function だけ。画面には出さない）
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
  return `<details class="ji-days"${warn.length ? ' data-warn="1"' : ''}><summary style="cursor:pointer;color:#e8833a">日別の明細を見る（${ds.length}日）${warn.length ? ' <b style="color:#b00">⚠ ずれあり</b>' : ''}</summary>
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
window.jiFill = async () => {
  if (JI_BUSY) return;
  const p = jiFillPlan();
  if (!p.upd.length && !p.add.length) { jiSay('入れる利用料はありません。' + (p.manual.length ? `手で入れた額が計算と違う人が ${p.manual.length}人います（そのままにしました）。` : '') + (p.hold.length ? `結果票待ち・要確認が ${p.hold.length}人います。` : '')); return; }
  const lines = [...p.upd.map(u => `・${JI_ROWS[u.i].child}：${jiYen(JI_ROWS[u.i].burden || 0)} → ${jiYen(u.c.amount)}`), ...p.add.map(a => `・${a.n}：（行を作る）${jiYen(a.c.amount)}`)];
  if (!confirm(`${JI_MONTH.slice(5)}月分の利用料に、計算した額を入れます。\n\n${lines.join('\n')}\n\n手で入れた額・結果票待ち・要確認の人には何もしません。支払いリンクは変わりません（古くなったリンクは、画面の注意に従って作り直してください）。\nよいですか？`)) return;
  JI_BUSY = true;
  let done = 0, err = '';
  try {
    for (const u of p.upd) {
      const body = { burden: u.c.amount, burden_source: u.c.source, burden_manual: false };
      if (DEMO) { Object.assign(JI_ROWS[u.i], body); done++; continue; }
      if (await jiPatch(u.i, body)) done++; else { err = JI_MSG; break; }
    }
    if (!err && p.add.length) {
      const rows = p.add.map(a => ({ ym: JI_MONTH, child: a.n, lunch: 0, snack: 0, burden: a.c.amount, burden_source: a.c.source, burden_manual: false }));
      if (DEMO) { rows.forEach(r => JI_ROWS.push(Object.assign({ pay_link: null, pay_link_amount: null, sent: false, adjust_yen: 0 }, r))); done += rows.length; }
      else {
        try { await sb('leo_jippi?on_conflict=ym,child', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(rows) }); done += rows.length; }
        catch (e) { err = e.message; }
      }
    }
  } finally { JI_BUSY = false; }
  JI_MSG = err ? `途中で止まりました（${done}件入れたあと）：${err}` : `計算した利用料を ${done}件に入れました。` + (p.manual.length ? `手で入れた額のままにした人が ${p.manual.length}人います。` : '') + (p.hold.length ? `結果票待ち・要確認の人が ${p.hold.length}人います。` : '');
  await renderLeoView('jippi');
};
window.jiUseCalc = async i => {
  const r = JI_ROWS[i], c = JI_CALC[r.child]; if (!c || c.state !== 'ok') return;
  if (!(await jiPatch(i, { burden: c.amount, burden_source: c.source, burden_manual: false }))) return;
  jiSay('計算した額にしました。' + (jiStale(r) ? '支払いリンクが古くなっています。作り直してください。' : '')); renderLeoView('jippi');
};
LEO_VIEWS.jippi = async function () {
  if (!canManage()) return '<p>この画面は児発管・管理者・事務の方だけが使えます。</p>';
  JI_ROWS = DEMO ? jiDemoRows() : await sb(`leo_jippi?ym=eq.${JI_MONTH}&order=child`);
  const days = jiDaysBy(JI_ROWS.length ? await jiDaysFor(JI_MONTH) : []);
  JI_CALC = await jiCalcLoad(JI_MONTH);
  const fp = jiFillPlan(), canFill = !!Object.keys(JI_CALC).length;
  const [y, m] = JI_MONTH.split('-').map(Number), sum = JI_ROWS.reduce((s, r) => s + jiAmt(r), 0), sent = JI_ROWS.filter(r => r.sent).length, stale = JI_ROWS.filter(jiStale).length;
  return `<h3>利用料実費請求</h3>${demoNote()}
    <p class="note">利用料（利用者負担額）は、「計算した利用料を入れる」ボタンで入れられます（無償化は0円／上限管理はレオの管理後の額／管理なしは総費用額の1割と上限の小さいほう）。手で直した利用料は、ボタンで上書きしません。お昼代は今日の日誌で食事が「あり」の日が1回300円、おやつ代はその日に入れた金額です。文面をコピーして、公式LINEで保護者に送ってください。ポータルからは送りません。</p>
    <p class="ptabs"><button onclick="JI_MSG='';JI_MONTH=jiMk(-1);renderLeoView('jippi')">← 前の月</button> <b>${y}年${m}月分</b> <button onclick="JI_MSG='';JI_MONTH=jiMk(1);renderLeoView('jippi')">次の月 →</button></p>
    ${JI_CALC_ERR ? `<p class="note" style="color:#b00">${esc(JI_CALC_ERR)}</p>` : ''}${canFill ? `<p><button onclick="jiFill()" ${fp.upd.length || fp.add.length ? '' : 'disabled title="入れる利用料はありません"'}>計算した利用料を入れる</button> <small>${fp.upd.length + fp.add.length ? `入れる：${fp.upd.length + fp.add.length}人` : '入れる利用料はありません'}${fp.manual.length ? `・手で入れた額が計算と違う：${fp.manual.length}人（そのまま）` : ''}${fp.hold.length ? `・結果票待ち／要確認：${fp.hold.length}人` : ''}</small></p>` : ''}
    ${JI_ROWS.length ? `<p>${JI_ROWS.length}人・合計 ${jiYen(sum)}・送信済み ${sent}/${JI_ROWS.length}・支払済み ${JI_ROWS.filter(r => r.paid_at).length}人</p>
    ${stale ? `<p class="err" style="color:#b00">金額が変わって古いままの支払いリンクが ${stale}件あります。「この月のリンクを作成／更新」を押すと、今の合計で作り直します。</p>` : ''}
    <p><button onclick="jiMake()">この月のリンクを作成／更新</button> <button onclick="jiSyncPays()">この月の入金を取り込む</button></p>` : '<p>この月の実費データはまだありません。今日の日誌で食事・おやつを入れると、ここにたまります。</p>'}
    <table class="tbl" style="width:100%;border-collapse:collapse"><tr><th>児童</th><th>利用料</th><th>お昼代</th><th>おやつ代</th><th>調整</th><th>合計</th><th>支払</th><th>Squareの支払いリンク</th><th>文面</th><th>送った</th></tr>
    ${JI_ROWS.map((r, i) => `<tr style="border-top:1px solid #ddd"><td>${esc(r.child)}<br><small>${esc(r.guardian || '')}</small></td>
      <td><input id="jb${i}" inputmode="numeric" autocomplete="off" value="${Number(r.burden) || 0}" style="width:6em" onchange="jiBurden(${i})">${jiCalcMini(r)}</td>
      <td>${jiYen(r.lunch)}</td><td>${jiYen(r.snack)}</td>
      <td>${Number(r.adjust_yen || 0) ? `${jiYen(r.adjust_yen)}<br><small>${esc(r.adjust_note || '')}</small>` : '—'}</td>
      <td><b>${jiYen(jiAmt(r))}</b></td>
      <td>${jiPayHtml(r)}</td>
      <td><input id="jl${i}" value="${esc(r.pay_link || '')}" placeholder="https://…" style="width:14em" onchange="jiLink(${i})">${jiStale(r) ? `<br><small style="color:#b00">⚠ ${jiYen(r.pay_link_amount || 0)}のときのリンクです。作り直してください</small>` : (jiLinkOk(r) ? `<br><small><a href="${esc(r.pay_link)}" target="_blank" rel="noopener">開いて確認</a>（${jiYen(r.pay_link_amount)}）</small>` : '')}<br><button onclick="jiMake(${i})" ${jiAmt(r) > 0 ? '' : 'disabled title="0円はリンクを作りません"'}>${jiStale(r) ? 'この人のリンクを作り直す' : 'この人のリンク'}</button></td>
      <td><button onclick="jiCopy(${i})" ${jiLinkOk(r) ? '' : (jiStale(r) ? 'disabled title="金額が変わっています。リンクを作り直してからコピーします"' : 'disabled title="支払いリンクを入れてからコピーします"')}>コピー</button></td>
      <td><label><input type="checkbox" ${r.sent ? 'checked' : ''} onchange="jiSent(${i},this.checked)"> ${r.sent && r.sent_at ? `<small>${esc(r.sent_at.slice(5, 10))}</small>` : '送信済み'}</label></td></tr>${(() => { const h = jiCalcHtml(r, i); return h ? `<tr><td colspan="10" style="padding:0 0 4px">${h}</td></tr>` : ''; })()}${(() => { const h = jiDaysHtml(days[r.child], r.lunch, r.snack); return h ? `<tr><td colspan="10" style="padding:0 0 8px">${h}</td></tr>` : ''; })()}`).join('')}</table>
    ${jiNewHtml()}
    <p id="jmsg" class="note">${esc(JI_MSG)}</p>
    <p class="note">お昼代・おやつ代は、今日の日誌を直すとここに反映されます。利用料は、ボタンで入れるか、この欄に手で入れます（手で入れた額は印がつき、ボタンでも日誌でも上書きしません）。調整はお昼・おやつ・利用料とは別に差し引き、日誌では上書きしません。金額が変わったあとの支払いリンクは古いままなので、作り直してください。「この月の入金を取り込む」は Square の完了した支払いを、一意に分かるときだけ支払済みにします。支払いリンクは、この画面から随時作成できます。金額が同じリンクは作り直しません。</p>`;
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
