// 金斗雲 請求CSV（居宅介護 J111請求書＋J121明細書／J611実績記録票）(#kintoun/seikyu)。ファイルを作るだけで、国保連へは送らない。
// 入力：kin_jisseki_line（#kintoun/jisseki の月次集計。署名済み＋職員名ありの訪問）・kin_user・kin_office_setting・kin_service_code・kin_supply。
// 形式は障害福祉サービス インタフェース仕様書（令和7年10月版）。J121 は茶夢（rydeen-src/billing/core.ts）と同じ並びで、サービス種類コードだけ 11（居宅介護）。
// 初版：取込送信ソフトのチェックで、エラーと金額を必ず確かめる（特定事業所加算の端数・契約情報・実績記録票の合計欄は要確認）。
(function (G) {
const Z = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲンァィゥェォャュョッー・', H = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜｦﾝｧｨｩｪｫｬｭｮｯｰ･';
const HAN = {}; [...Z].forEach((z, i) => HAN[z] = H[i]);
[...'ガギグゲゴザジズゼゾダヂヅデドバビブベボヴ'].forEach((z, i) => HAN[z] = 'ｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾊﾋﾌﾍﾎｳ'[i] + 'ﾞ'); [...'パピプペポ'].forEach((z, i) => HAN[z] = 'ﾊﾋﾌﾍﾎ'[i] + 'ﾟ');
const hankaku = s => [...String(s || '').normalize('NFKC')].map(ch => ch === '\u3000' ? ' ' : (HAN[ch] ?? ch)).join('');

const q = v => v === '' || v == null ? '' : '"' + String(v).replace(/"/g, '""') + '"';
const toCsv = rows => rows.map(r => r.map(q).join(',')).join('\r\n') + '\r\n';
const rec = (n, o) => { const r = Array(n).fill(''); for (const k in o) { if (k < 1 || k > n) throw new Error('項番範囲外 ' + k); r[k - 1] = o[k] == null ? '' : String(o[k]); } return r; };
const pad = (v, w) => String(v).padStart(w, '0'), fl = Math.floor;
const nextYm = ym => { let y = +ym.slice(0, 4), m = +ym.slice(4) + 1; if (m > 12) { y++; m = 1; } return y + String(m).padStart(2, '0'); };
const wrap = (d, kind, office, ymn) => [['1', '1', '0', String(d.length), kind, '0', office, '0', '1', ymn, ''], ...d.map((p, i) => ['2', String(i + 2), ...p]), ['3', String(d.length + 2)]];
const SVC = '11', FORM = '0101';
const DECIDE = { 身体介護: '111000', 家事援助: '112000', 通院伴う: '113000', 通院伴わず: '114000', 乗降: '115000' };
const hm = t => { const p = String(t || '').split(':'); return p.length < 2 ? null : +p[0] * 60 + +p[1]; };
const hhmm = t => { const m = hm(t); return m == null ? '' : pad(fl(m / 60), 2) + pad(m % 60, 2); };
const hrs5 = h => pad(Math.round(h * 100), 5);   // 時間数：整数3桁＋小数2桁
const hrs4 = h => pad(Math.round(h * 100), 4);   // 実績の算定時間数：整数2桁＋小数2桁
// 算定コードの memo（例：[r8取込] 家事日０．５ / 通院等介助(身体を伴う) / …）から、算定時間数と「身体を伴う」かを読む
function codeInfo(c) { const memo = String((c && c.memo) || ''), tok = memo.replace(/^\[[^\]]*\]\s*/, '').split(' / ')[0].normalize('NFKC');
  const m = /([0-9]+(?:\.[0-9]+)?)$/.exec(tok), jouko = /乗降/.test(tok);
  const kind = c && c.service === '身体介護' ? '身体介護' : c && c.service === '家事援助' ? '家事援助' : jouko ? '乗降' : /身体を伴う/.test(memo.normalize('NFKC')) ? '通院伴う' : '通院伴わず';
  return { kind, hours: m ? +m[1] : null, jouko }; }
const half = s => hankaku(s).replace(/[^ -~ｦ-ﾟ]/g, '');
// 率の加算を、基本（＋特定事業所加算）の単位数にかける（四捨五入）。
function additions(office) { const a = (office && office.additions) || []; const on = code => a.find(x => x.code === code && x.active);
  const rate = x => { if (!x) return 0; const m = /([0-9.]+)\s*\/\s*([0-9.]+)|([0-9.]+)\s*%/.exec(String(x.value || '').replace('+', '')); if (!m) return 0; return m[3] ? +m[3] / 100 : +m[1] / +m[2]; };
  return { toku: on('6011') ? { code: SVC + '6011', rate: rate(on('6011')) } : null, shogu: on('5175') ? { code: SVC + '5175', rate: rate(on('5175')) } : null }; }
// lines: kin_jisseki_line[]、users: kin_user[]、codes: kin_service_code[]、supply: kin_supply[]、office: kin_office_setting 1行
// opt: { unitPrice, regionCode, today }
function build(ym, o) {
  const office = String(o.office.office_no || ''), warn = [], block = [], addn = additions(o.office);
  const price = Number(o.unitPrice), region = pad(o.regionCode || '', 2);
  if (!/^\d{10}$/.test(office)) block.push('事業所番号が10桁ではありません（金斗雲の事業所設定）');
  if (!(price > 0)) block.push('単位数単価が入っていません');
  if (!/^\d{2}$/.test(region)) block.push('地域区分コード（2桁）が入っていません');
  const byCode = {}; (o.codes || []).forEach(c => byCode[c.code] = c);
  const bills = [];
  for (const u of o.users) {
    const ls = o.lines.filter(l => l.user_id === u.id && String(l.month || ym.slice(0, 4) + '-' + ym.slice(4)).replace('-', '') === ym).sort((a, b) => (a.service_date + a.start_time) < (b.service_date + b.start_time) ? -1 : 1);
    if (!ls.length) continue;
    const who = u.name || ('ID' + u.id);
    const bad = ls.filter(l => !l.service_code || l.review);
    if (bad.length) block.push(`${who}：算定コードが決まっていない訪問が ${bad.length} 件あります（#kintoun/jisseki で直して集計し直す）`);
    if (!/^\d{10}$/.test(String(u.jukyusha_no || '').trim())) block.push(`${who}：受給者証番号（10桁）が未登録です`);
    if (!/^\d{6}$/.test(String(u.city_no || '').trim())) block.push(`${who}：市町村番号（6桁）が未登録です`);
    if (!u.name_kana) warn.push(`${who}：氏名カナが空です（カナ欄は空になります）`);
    if (u.cap_amount == null) block.push(`${who}：利用者負担上限月額が未登録です`);
    if (u.cap_mgmt) warn.push(`${who}：上限額管理あり。管理結果（#leo/jogan_uke の結果票）に合わせて、利用者負担額・指定事業所番号をソフトで直してください`);
    const det = {}; let base = 0;
    for (const l of ls.filter(l => l.service_code && !l.review)) { const k = SVC + l.service_code; (det[k] ||= [l.units, 0])[1]++; base += l.units; }
    let units = base, toku = 0;
    if (addn.toku && addn.toku.rate) { toku = ls.filter(l => l.service_code && !l.review).reduce((s, l) => s + Math.round(l.units * addn.toku.rate), 0); if (toku) { det[addn.toku.code] = [toku, 1]; units += toku; } }
    if (addn.shogu && addn.shogu.rate) { const s = Math.round(units * addn.shogu.rate); if (s) { det[addn.shogu.code] = [s, 1]; units += s; } }
    const cost = fl(units * price), ichi = fl(cost / 10), cap = Number(u.cap_amount || 0), burden = Math.min(ichi, cap), benefit = cost - burden;
    const days = [...new Set(ls.map(l => l.service_date))];
    // 実績記録票の明細
    let seq = 0; const perDay = {}, det611 = []; const sum = { 身体介護: 0, 通院伴う: 0, 家事援助: 0, 通院伴わず: 0, 乗降: 0 };
    for (const l of ls.filter(l => l.service_code && !l.review)) { const ci = codeInfo(byCode[l.service_code]); if (ci.hours == null && !ci.jouko) { warn.push(`${who} ${l.service_date}：算定時間数が算定コード表から読めません（実績記録票の時間数が空になります）`); }
      seq++; const d = l.service_date.slice(8); perDay[d] = (perDay[d] || 0) + 1;
      det611.push({ seq, day: d, nth: perDay[d], decide: ci.kind === '乗降' ? DECIDE.乗降 : DECIDE[ci.kind], start: hhmm(l.start_time), end: hhmm(l.end_time), hours: ci.hours, jouko: ci.jouko });
      sum[ci.kind] += ci.jouko ? 1 : (ci.hours || 0); }
    bills.push({ u, who, ls, det, units, cost, ichi, burden, benefit, days, det611, sum, toku });
  }
  if (!bills.length) block.push('この月の集計がありません（先に #kintoun/jisseki で「全員を集計」してください）');
  const claims = [], jis = [], cities = {};
  for (const b of bills) (cities[String(b.u.city_no || '').trim()] ||= []).push(b);
  const S = (a, f) => a.reduce((s, x) => s + x[f], 0);
  for (const city of Object.keys(cities).sort()) { const bs = cities[city];
    claims.push(rec(23, { 1: 'J111', 2: '01', 3: ym, 4: city, 5: office, 6: S(bs, 'benefit'), 7: bs.length, 8: S(bs, 'units'), 9: S(bs, 'cost'), 10: S(bs, 'benefit'), 12: S(bs, 'burden'), 17: bs.length, 18: S(bs, 'units'), 19: S(bs, 'cost'), 20: S(bs, 'benefit'), 22: S(bs, 'burden') }));
    claims.push(rec(14, { 1: 'J111', 2: '02', 3: ym, 4: city, 5: office, 6: '1', 7: SVC, 8: bs.length, 9: S(bs, 'units'), 10: S(bs, 'cost'), 11: S(bs, 'benefit'), 13: S(bs, 'burden') }));
    for (const b of bs) { const u = b.u, h = String(u.jukyusha_no || '').trim(), kanri = !!u.cap_mgmt;
      claims.push(rec(35, { 1: 'J121', 2: '01', 3: ym, 4: city, 5: office, 6: h, 8: half(u.name_kana), 10: region, 11: '1', 12: Number(u.cap_amount || 0), 13: '1', 20: b.units, 21: b.cost, 22: b.burden, 25: b.burden, 26: kanri ? b.burden : '', 27: b.burden, 28: b.benefit }));
      const start = String(u.start_date || u.contract_start || '').replace(/-/g, '') || b.days[0].replace(/-/g, '');
      claims.push(rec(12, { 1: 'J121', 2: '02', 3: ym, 4: city, 5: office, 6: h, 7: SVC, 8: start, 10: b.days.length }));
      for (const code of Object.keys(b.det).sort()) { const [un, t] = b.det[code]; claims.push(rec(11, { 1: 'J121', 2: '03', 3: ym, 4: city, 5: office, 6: h, 7: code, 8: un, 9: t, 10: un * t })); }
      claims.push(rec(33, { 1: 'J121', 2: '04', 3: ym, 4: city, 5: office, 6: h, 7: SVC, 8: '1', 9: b.days.length, 10: b.units, 11: String(Math.round(price * 1000)), 12: '0', 13: b.cost, 14: b.ichi, 15: b.ichi, 16: b.burden, 20: kanri ? b.burden : '', 21: b.burden, 22: b.benefit }));
      // 契約情報：決定サービスコードごと。契約量（時間）は kin_supply の月の支給量。ない決定コードは出さない
      const kinds = [...new Set(b.det611.map(d => d.decide))];
      for (const dc of kinds) { const svcName = Object.keys(DECIDE).find(k => DECIDE[k] === dc), want = svcName === '身体介護' ? '身体介護' : svcName === '家事援助' ? '家事援助' : '通院等介助';
        const sp = (o.supply || []).filter(s => s.user_id === u.id && s.service === want && s.amount_unit === '時間' && s.monthly_amount != null);
        const qty = sp.length ? sp.reduce((s, x) => s + Number(x.monthly_amount), 0) : null;
        if (qty == null) { warn.push(`${b.who}：${want}の契約支給量（時間）が登録されていないので、契約情報（J121 05）を出していません。取込ソフトで追加してください`); continue; }
        claims.push(rec(11, { 1: 'J121', 2: '05', 3: ym, 4: city, 5: office, 6: h, 7: dc, 8: hrs5(qty), 9: String(u.contract_start || '').replace(/-/g, '') || ym + '01', 11: '1' })); }
      const S5 = k => hrs5(b.sum[k]);
      const t1 = b.sum.身体介護, t2 = b.sum.通院伴う, t3 = b.sum.家事援助, t4 = b.sum.通院伴わず;
      jis.push(rec(172, { 1: 'J611', 2: '01', 3: ym, 4: city, 5: office, 6: h, 7: FORM, 16: t1 ? S5('身体介護') : '', 19: t1 ? S5('身体介護') : '', 20: t2 ? S5('通院伴う') : '', 23: t2 ? S5('通院伴う') : '', 24: t3 ? S5('家事援助') : '', 26: t3 ? S5('家事援助') : '', 27: t4 ? S5('通院伴わず') : '', 29: t4 ? S5('通院伴わず') : '', 30: b.sum.乗降 ? pad(b.sum.乗降, 3) : '', 32: b.sum.乗降 ? pad(b.sum.乗降, 3) : '' }));
      for (const d of b.det611) jis.push(rec(113, { 1: 'J611', 2: '02', 3: ym, 4: city, 5: office, 6: h, 7: FORM, 8: pad(d.seq, 3), 9: d.day, 10: pad(d.nth, 2), 11: d.decide, 12: '11', 14: d.start, 15: d.end, 16: d.jouko ? '' : (d.hours == null ? '' : hrs4(d.hours)), 17: d.jouko ? '01' : '', 19: '1' })); } }
  const ymn = nextYm(ym);
  return { claim: wrap(claims, 'J11', office, o.today ? String(o.today).replace('-', '').slice(0, 6) > ymn ? String(o.today).replace('-', '').slice(0, 6) : ymn : ymn), jisseki: wrap(jis, 'J61', office, o.today && String(o.today).replace('-', '').slice(0, 6) > ymn ? String(o.today).replace('-', '').slice(0, 6) : ymn), bills, warn, block };
}
const api = { build, toCsv, codeInfo, additions, DECIDE };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
G.KinBilling = api;
if (typeof document === 'undefined') return;

// ===== 画面 =====
const KB = { month: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 7), price: '', region: '' };
const KB_AREA = { '1級地': '01', '2級地': '02', '3級地': '03', '4級地': '04', '5級地': '05', '6級地': '06', '7級地': '07', その他: '20' };
async function renderKinSeikyu() {
  const back = `<button class="back noprint" onclick="location.hash='kintoun'">← 金斗雲へ</button>`;
  if (typeof DEMO !== 'undefined' && DEMO) { $('view').innerHTML = back + '<p>見本モードでは表示しません（ログイン後に開きます）。</p>'; return; }
  if (typeof canSeikyu === 'function' ? !canSeikyu() : (typeof canManage === 'function' && !canManage())) { $('view').innerHTML = back + '<p>この画面は事務・管理者・児発管・請求担当のかたが使います。</p>'; return; }
  $('view').innerHTML = back + '<p>読み込み中…</p>';
  try {
    const m = KB.month;
    const [off, users, lines, codes, supply] = await Promise.all([sb('kin_office_setting?select=*&order=id&limit=1'), sb('kin_user?select=*&order=name'), sb(`kin_jisseki_line?month=eq.${m}&select=*&order=user_id,service_date,start_time`), sb('kin_service_code?select=code,service,memo'), sb('kin_supply?select=user_id,service,monthly_amount,amount_unit')]);
    if (!window.Encoding) await new Promise((ok, ng) => { const s = document.createElement('script'); s.src = 'vendor/encoding.min.js'; s.onload = ok; s.onerror = ng; document.head.appendChild(s); });
    const o = off[0] || {}; if (!KB.region) KB.region = o.area_grade_code || KB_AREA[o.area_grade] || '';
    if (!KB.price) KB.price = '';
    const priceNote = /単価([0-9.]+)円/.exec(o.memo || '');
    const r = build(m.replace('-', ''), { office: o, users, lines, codes, supply, unitPrice: KB.price || '', regionCode: KB.region, today: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10) });
    const yen = n => Number(n).toLocaleString('ja-JP'), ym = m.replace('-', ''), yymm = ym.slice(2);
    const file = (rows, name) => { const b = new Blob([new Uint8Array(Encoding.convert(Encoding.stringToCode(toCsv(rows)), { to: 'SJIS', from: 'UNICODE' }))], { type: 'text/csv' }); return `<a class="card" style="display:inline-block" href="${URL.createObjectURL(b)}" download="${name}">⬇ ${name}</a>`; };
    $('view').innerHTML = back + `<h3>請求CSVを作る（金斗雲・居宅介護）</h3>
      <p class="note">ここで作るのはファイルだけです。国保連への送信は今まで通り「取込送信ソフト」で、中身を確かめてから会長が行います。初版のため、取込ソフトのチェックで、エラーと金額を必ず確かめてください。</p>
      <p>月 <input type="month" value="${esc(m)}" onchange="KB.month=this.value||KB.month;renderKinSeikyu()"> ／ 単位数単価（円）<input id="kb_price" type="number" step="0.01" value="${esc(KB.price)}" placeholder="${priceNote ? esc(priceNote[1]) : ''}" style="width:90px"> ／ 地域区分コード <input id="kb_region" value="${esc(KB.region)}" style="width:50px"> <button class="inl" onclick="KB.price=$('kb_price').value;KB.region=$('kb_region').value;renderKinSeikyu()">反映</button></p>
      <p class="note">単価は台帳の事業所設定のメモに「${priceNote ? esc(priceNote[0]) : '記載なし'}」とあります（令和8年度の改定後は未確認）。確かめてから入れてください。地域区分は7級地＝07です。</p>
      <p class="note">先に <a href="#kintoun/jisseki">サービス提供実績記録表</a> で「全員を集計」してください。署名済み＋職員名ありの訪問だけが対象です。</p>
      ${r.block.length ? `<div class="card" style="background:#f3e0d4"><b>作れません。次を直してください。</b>${r.block.map(w => `<p class="note" style="color:#c00">⚠ ${esc(w)}</p>`).join('')}</div>` : `<p>${file(r.claim, `J111${yymm}.CSV`)} ${file(r.jisseki, `J611${yymm}.CSV`)}</p>
      <table class="tbl"><tr><th>利用者</th><th>日数</th><th>単位</th><th>費用</th><th>利用者負担</th><th>給付費</th></tr>${r.bills.map(b => `<tr><td>${esc(b.who)}</td><td>${b.days.length}</td><td>${yen(b.units)}</td><td>${yen(b.cost)}</td><td>${yen(b.burden)}</td><td>${yen(b.benefit)}</td></tr>`).join('')}</table>`}
      <h4>要確認</h4>${r.warn.length ? r.warn.map(w => `<p class="note" style="color:#c00">⚠ ${esc(w)}</p>`).join('') : '<p>気になる点はありません。</p>'}
      <p class="note">特定事業所加算Ⅱ・処遇改善加算は、台帳の事業所設定（有効なもの）の率で計算します。特定事業所加算の端数（1回ごとの四捨五入）と、実績記録票の合計欄・契約情報は、取込ソフトのチェックで確かめてください。</p>`;
  } catch (e) { $('view').innerHTML = back + `<p>${esc(e.message)}</p>`; }
}
G.KB = KB; G.renderKinSeikyu = renderKinSeikyu;
})(typeof window !== 'undefined' ? window : globalThis);
