// 「私への依頼」（staff_todo）の自動済。完了条件をポータルのデータで確かめられる依頼は、開いたときに自動で「済」にする。
// 動かす場所：ホームの「あなたへのお知らせ」（homeTodo）・「私への依頼」画面・レオのホーム上の欄・管理者の朝の確認。
// ルール：
//  ・済にするのは「終わった証拠がデータにある」ときだけ。読めない・空・エラーのときは何もしない（未完了のまま）。
//  ・済にしたら note に「自動で済（日時）：理由」を足す。画面に出し、「もどす」で未完了に戻せる（戻した依頼は二度と自動で済にしない）。
//  ・本人（assignee）か can_manage の人が staff_todo の status/note を直す、今の権限の範囲だけ。DBの変更はしない。
// 自動の済は 研修テスト・税カレンダー・打刻の申告（DB側）・同意リンク（DB側）にもある。それは触らない。
const TA_MARK = '自動で済', TA_BACK = '【手動に戻した】', TA_TTL = 60000;
const TA = { memo: {}, run: {}, last: {} };
const taJst = () => new Date(Date.now() + 9 * 3600000).toISOString();
const taNm = s => String(s || '').replace(/[\s　]/g, '');
const taYmRange = ym => { const [y, m] = ym.split('-').map(Number); const last = new Date(y, m, 0).getDate(); return [ym + '-01', ym + '-' + String(last).padStart(2, '0')]; };
const taMemo = (k, fn) => { const o = TA.memo[k]; if (o && Date.now() - o.at < TA_TTL) return o.p; const p = Promise.resolve().then(fn); TA.memo[k] = { at: Date.now(), p }; p.catch(() => { delete TA.memo[k]; }); return p; };
// 自動で済にできる種類（source_key）。依頼の画面で「自動で済になります」と出す目印にも使う
function taKind(key) {
  const k = String(key || '');
  let m;
  if ((m = /^leo:close:(\d{4}-\d{2}):(nikki|kakunin|jippi|handoff)$/.exec(k))) return { kind: m[2] === 'kakunin' ? 'kakunin' : 'close_' + m[2], ym: m[1] };
  if ((m = /^leo:kakunin:(\d{4}-\d{2})$/.exec(k))) return { kind: 'kakunin', ym: m[1] };
  if ((m = /^leo:plan:(.+)$/.exec(k))) return { kind: 'plan', name: m[1] };
  if ((m = /^leo:cert:(.+):(contract_end|valid_to|cap_to)$/.exec(k))) return { kind: 'cert', name: m[1], field: m[2] };
  if (k === 'leo:hiyari:open') return { kind: 'hiyari' };
  if (k === 'leo:edits:衝突') return { kind: 'edits' };
  if ((m = /^ht:([A-Za-z0-9_-]+):([A-Za-z0-9_-]+)$/.exec(k))) return { kind: 'ht', training: m[1], staff: m[2] };
  if ((m = /^esign:[a-z_]+:(\d+)$/.exec(k))) return { kind: 'esign', id: m[1] };
  if ((m = /^banto:(msg|chair):(\d+)$/.exec(k))) return { kind: 'banto_msg', id: m[2] };
  return null;
}
// DB側で自動済になっているもの（表示の目印だけ）
const taDbAuto = key => /^(taxcal:|dakoku:req:)/.test(String(key || ''));
const taAutoCapable = key => !!taKind(key) || taDbAuto(key);

// 実績確認：その月の確認リンクが全部「送った（コピーした）」か「確認済み」で、実績のある子ぜんぶにリンクがある
async function taEvalKakunin(ym) {
  const [a, b] = taYmRange(ym);
  const links = await sb(`leo_confirm_links?month=eq.${ym}&select=token,child,line_sent_at`) || [];
  if (!links.length) return null;
  const toks = links.map(l => l && l.token).filter(Boolean);
  const confs = toks.length ? (await sb(`leo_confirmations?select=token,submitted_at&token=in.(${toks.join(',')})`) || []) : [];
  const done = new Set(confs.filter(c => c && c.token).map(c => c.token));
  const [js, ns] = await Promise.all([sb(`leo_jisseki?day=gte.${a}&day=lte.${b}&select=child&limit=5000`), sb(`leo_nikki?day=gte.${a}&day=lte.${b}&kind=eq.利用&select=child&limit=5000`)]);
  const kids = [...new Set([...(js || []), ...(ns || [])].map(r => r && r.child).filter(Boolean))];
  const match = c => links.find(l => l && (typeof jdMatchLink === 'function' ? jdMatchLink([l], c) : taNm(l.child) === taNm(c)));
  if (kids.some(c => !match(c))) return null;
  if (links.some(l => !l.line_sent_at && !done.has(l.token))) return null;
  return `${+ym.slice(5)}月分の実績確認が${links.length}家庭ぜんぶ「送った」か「確認済み」になりました`;
}
// 月末チェック：要修正0件・日誌も実績もない予定なし。データが読めていない（空）ときは何もしない
async function taEvalNikki(ym) {
  if (typeof leoLoadCheckPack !== 'function' || typeof leoBuildMonthCheck !== 'function') return null;
  if (ym >= today().slice(0, 7)) return null;
  const pack = await leoLoadCheckPack(ym);
  if (!pack || !(pack.events || []).length || !(pack.nikki || []).length || !(pack.jisseki || []).length) return null;
  const res = leoBuildMonthCheck(pack);
  if (res.fix !== 0 || res.rows.some(r => r.kind === 'no_record')) return null;
  return `${+ym.slice(5)}月の月末チェックが要修正0件になりました`;
}
// 実費請求：金額のある子ぜんぶに「送信済み」か「支払済み」の印
async function taEvalJippi(ym) {
  const rows = await sb(`leo_jippi?ym=eq.${ym}&select=child,lunch,snack,burden,adjust_yen,sent,paid_at`) || [];
  const bill = rows.filter(r => Number(r.lunch) + Number(r.snack) + Number(r.burden || 0) + Number(r.adjust_yen || 0) > 0);
  if (!bill.length || bill.some(r => !r.sent && !r.paid_at)) return null;
  return `${+ym.slice(5)}月分の実費請求が${bill.length}人ぜんぶ「送信済み」か「支払済み」になりました`;
}
// 上限管理を始められます：上限管理（#leo/jogan_list）の工程が、管理のある子ぜんぶ「済み」（送り終わった／実費請求に入った）
// 2026-12-04 から金額は実績から自動。手入力の leo_jogan_amount は見ない
async function taEvalHandoff(ym) {
  const ST = typeof LEO_JG_STEPS !== 'undefined' ? LEO_JG_STEPS : (typeof window !== 'undefined' ? window.LEO_JG_STEPS : null);
  if (!ST || typeof ST.monthItems !== 'function') return null;
  const items = (await ST.monthItems(ym) || []).filter(x => x && x.steps);
  if (!items.length || items.some(x => !x.done)) return null;
  return `${+ym.slice(5)}月分の上限管理が対象の${items.length}人ぜんぶ済みになりました`;
}
// 個別支援計画：本案の同意まで済み／退所／次の計画が始まる前に退所予定（今日やることに出なくなる条件と同じ）
async function taEvalPlan(name) {
  if (typeof planData !== 'function' || typeof planChildStatus !== 'function') return null;
  const [D0, LEFT] = await Promise.all([taMemo('plandata', planData), taMemo('left', loadLeftIndex)]);
  const row = (D0.rows || []).find(r => r && r['児童名'] && taNm(r['児童名']) === taNm(name));
  if (!row) return null;
  const tday = today(), s = planChildStatus(row, D0, LEFT, tday, new Date(tday + 'T00:00:00+09:00'));
  if (s.gone) return '退所しました（記録は残っています）';
  if (s.leavingBeforeNext && s.st < 7) return '次の計画が始まる前に退所の予定です';
  if (s.st >= 7) return '本案の同意まで済みました';
  return null;
}
// 受給者証などの終わりの日：日付が7日より先に直った／退所
async function taEvalCert(name, field) {
  if (typeof leoCertRows !== 'function') return null;
  const rows = await taMemo('certrows', leoCertRows);
  const r = (rows || []).find(x => x && x.name && taNm(x.name) === taNm(name));
  if (!r) return null;
  const tday = today();
  if (typeof leftDone === 'function') { const LEFT = await taMemo('left', loadLeftIndex); if (leftDone(LEFT, r.name, tday)) return '退所しました'; }
  const end = String(r[field] || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(end) || leoDaySpan(tday, end) <= 7) return null;
  return `終わりの日が ${leoCertMd(end, tday)} に直りました`;
}
// ヒヤリハット・日誌の直しの衝突：件数が0。見えない人には0件に見えるので、依頼を受けた本人（児発管・事務・管理者）が開いたときだけ判定する
const taMine = x => typeof myUid === 'function' && typeof canManage === 'function' && canManage() && !!x && x.assignee === myUid();
async function taEvalHiyari() {
  const rows = await sb('hiyari?office=eq.' + encodeURIComponent('レオ') + '&status=eq.' + encodeURIComponent('未確認') + '&select=id&limit=1');
  return Array.isArray(rows) && rows.length === 0 ? 'ヒヤリハットの未確認が0件になりました' : null;
}
async function taEvalEdits() {
  const rows = await sb('leo_edits?status=eq.' + encodeURIComponent('衝突') + '&select=id&limit=1');
  return Array.isArray(rows) && rows.length === 0 ? '反映できなかった日誌の直しが0件になりました' : null;
}
async function taEvalHt(x, k) {
  const q = `ht_records?training_id=eq.${encodeURIComponent(k.training)}&staff_id=eq.${encodeURIComponent(k.staff)}&passed=eq.${encodeURIComponent('合格')}` + (x.created_at ? `&taken_at=gte.${encodeURIComponent(x.created_at)}` : '') + '&select=id&limit=1';
  const rows = await sb(q);
  return rows && rows.length ? '研修テストの合格の記録があります' : null;
}
async function taEvalEsign(k) {
  const rows = await sb(`staff_docs?id=eq.${k.id}&select=status`);
  return rows && rows[0] && ['signed', 'paper'].includes(rows[0].status) ? '署名（または紙の登録）が済みました' : null;
}
async function taEvalBantoMsg(k) {
  const rows = await sb(`banto_msg?id=eq.${k.id}&select=staff_seen`);
  return rows && rows[0] && rows[0].staff_seen === true ? '返事を読みました' : null;
}
// 1件を判定。済にしてよいなら理由の文、まだなら null。エラーも null（何もしない）
async function taEval(x) {
  const k = taKind(x && x.source_key);
  if (!k || !x || x.status === 'done' || String(x.note || '').includes(TA_BACK)) return null;
  if (/^(close_|kakunin)/.test(k.kind) && !(typeof canManage === 'function' && canManage())) return null; // 月締めの確認は、全部のデータが見える人（児発管・事務・管理者）が開いたときだけ
  try {
    switch (k.kind) {
      case 'kakunin': return await taMemo('kakunin:' + k.ym, () => taEvalKakunin(k.ym));
      case 'close_nikki': return await taMemo('nikki:' + k.ym, () => taEvalNikki(k.ym));
      case 'close_jippi': return await taMemo('jippi:' + k.ym, () => taEvalJippi(k.ym));
      case 'close_handoff': return await taMemo('handoff:' + k.ym, () => taEvalHandoff(k.ym));
      case 'plan': return await taEvalPlan(k.name);
      case 'cert': return await taEvalCert(k.name, k.field);
      case 'hiyari': return taMine(x) ? await taMemo('hiyari', taEvalHiyari) : null;
      case 'edits': return taMine(x) ? await taMemo('edits', taEvalEdits) : null;
      case 'ht': return await taEvalHt(x, k);
      case 'esign': return await taEvalEsign(k);
      case 'banto_msg': return await taEvalBantoMsg(k);
    }
  } catch (e) { }
  return null;
}
const taNote = (x, why) => { const d = taJst(), md = +d.slice(5, 7) + '/' + +d.slice(8, 10) + ' ' + d.slice(11, 16);
  return ((x.note ? String(x.note).replace(/／?自動で済（[^）]*）：[^／]*/g, '').slice(0, 700) + '／' : '') + `${TA_MARK}（${md}）：${why}`).slice(0, 1000); };
async function taMarkDone(x, why) {
  const note = taNote(x, why);
  await sb(`staff_todo?id=eq.${x.id}&status=neq.done`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'done', note }) });
  x.status = 'done'; x.note = note;
}
// 開いている依頼の一覧を渡すと、自動で済にできるものを済にして、{ open: まだ残るもの, done: [{ x, why }] } を返す
async function taAuto(list) {
  const out = { open: [], done: [] };
  if (typeof DEMO !== 'undefined' && DEMO) { out.open = list || []; return out; }
  await Promise.all((list || []).map(async x => {
    if (!x || !x.source_key || !taKind(x.source_key)) return;
    const p = TA.run[x.id] || (TA.run[x.id] = (async () => {
      const t0 = TA.last['t' + x.id]; // 同じ依頼は60秒に1回だけ確かめる
      if (t0 && Date.now() - t0 < TA_TTL) return null;
      TA.last['t' + x.id] = Date.now();
      const why = await taEval(x);
      if (!why) return null;
      try { await taMarkDone(x, why); return why; } catch (e) { return null; }
    })());
    const why = await p;
    if (why) out.done.push({ x, why });
  }));
  const ids = new Set(out.done.map(d => d.x.id));
  out.open = (list || []).filter(x => x && !ids.has(x.id) && x.status !== 'done');
  setTimeout(() => { Object.keys(TA.run).forEach(id => { delete TA.run[id]; }); }, 3000);
  return out;
}
// 自動で済にしたものを、依頼の一覧から消えた理由として見せる文（ホーム・私への依頼）
function taBannerHtml(done) {
  if (!done || !done.length) return '';
  const e = typeof esc === 'function' ? esc : s => String(s);
  return `<div class="card ta-banner" style="background:#e8f3ec"><b>🔄 次の依頼は終わっていたので、自動で「済」にしました</b>` + done.map(d =>
    `<p style="margin:6px 0">・${e(d.x.title)}<br><small>${e(d.why)}　<a href="javascript:void 0" onclick="taUndo(${d.x.id});return false">違うので、もどす</a></small></p>`).join('') + '</div>';
}
// 「もどす」：未完了に戻し、以後は自動で済にしない（手で済にするまで）
async function taUndo(id) {
  try {
    const r = await sb(`staff_todo?id=eq.${id}&select=note`); const old = (r && r[0] && r[0].note) || '';
    const note = (old.replace(/／?自動で済（[^）]*）：[^／]*/g, '') + (old.includes(TA_BACK) ? '' : '／' + TA_BACK)).replace(/^／/, '').slice(0, 1000);
    await sb(`staff_todo?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'open', note }) });
    if (typeof renderReport === 'function' && location.hash.replace('#', '') === 'report') renderReport(); else if (typeof homeTodo === 'function') homeTodo();
  } catch (e) { alert(e.message); }
}
// 自分の最近の自動済（14日）。「私への依頼」の下に出す
async function taRecentHtml(me) {
  try {
    const since = new Date(Date.now() - 14 * 864e5).toISOString();
    const rows = await sb(`staff_todo?assignee=eq.${me}&status=eq.done&note=ilike.${encodeURIComponent('*' + TA_MARK + '（*')}&updated_at=gte.${encodeURIComponent(since)}&order=updated_at.desc&limit=8&select=id,title,note,updated_at`) || [];
    if (!rows.length) return '';
    const e = typeof esc === 'function' ? esc : s => String(s);
    return `<h3>自動で済になった依頼（この2週間）</h3>` + rows.map(r => { const m = /自動で済（([^）]*)）：([^／]*)/.exec(r.note || '');
      return `<div class="card"><b>${e(r.title)}</b><br><small>${m ? e(m[1] + '　' + m[2]) : ''}　<a href="javascript:void 0" onclick="taUndo(${r.id});return false">違うので、もどす</a></small></div>`; }).join('');
  } catch (e) { return ''; }
}
// メモの「終わったら「済」を押してください。」は、自動で済になる依頼では言い換える（表示だけ）
function taNoteText(x) {
  const n = String((x && x.note) || '');
  if (!x || !taAutoCapable(x.source_key)) return n;
  return n.replace(/終わったら「済」を押してください。/g, '終わると、ポータルを開いたときに自動で「済」になります。');
}
// 番頭さんの案内（banto:guide）は、番頭さんの画面を開いたら済
async function taBantoOpened() {
  if (typeof DEMO !== 'undefined' && DEMO) return;
  try {
    const me = typeof myUid === 'function' ? myUid() : null; if (!me) return;
    const rows = await sb(`staff_todo?assignee=eq.${me}&status=neq.done&source_key=like.${encodeURIComponent('banto:guide:*')}&select=id,note`) || [];
    for (const x of rows) await taMarkDone(x, '番頭さんの画面を開きました');
  } catch (e) { }
}
