// 実費画面「計算した利用料を入れる」の画面テスト（架空データのみ・Supabase への通信は全部ここで差し替え）。
// 使い方: リポジトリ直下で python3 -m http.server 8099 を動かしたまま
//   node tools/leo_jippi_burden_ui_test.js   （puppeteer-core と /usr/bin/google-chrome が必要）
const puppeteer = require('puppeteer-core'), JGU = require('../jogan_uke_lib.js');
const BASE = 'http://localhost:8099/', SB = 'https://zvrardoyxocmqhvyddnf.supabase.co', YM = '2026-11';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; }; const sleep = ms => new Promise(r => setTimeout(r, ms));
const kids = [['児童A', 'A', 4600, false], ['児童B', 'B', 4600, false], ['児童C', 'none', 37200, false], ['児童D', 'none', 4600, true], ['児童E', 'A', 4600, false]]
  .map(([name, , cap, m]) => ({ name, kind: '放デイ', cap_monthly: cap, mushouka: m }));
const kanri = [{ child: '児童A', pattern: 'A', active: true }, { child: '児童B', pattern: 'B', active: true }, { child: '児童C', pattern: 'none', active: true }, { child: '児童D', pattern: 'none', active: true }, { child: '児童E', pattern: 'A', active: true }];
const days = ['2026-11-04', '2026-11-05', '2026-11-06', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13'];
const nikki = []; kids.forEach(k => days.forEach((d, i) => nikki.push({ day: d, row_no: 1, kind: '利用', child: k.name, start_time: '14:00', end_time: '17:00', pick_driver: '職員', drop_driver: i % 2 ? '職員' : '送迎なし' })));
const results = [{ child: '児童A', version: 1, is_test: false, provisional: false, lines: [{ office_id: 'leo', after: 3100 }] }];
const kmonth = [{ child: '児童B', leo_burden: 1200 }];
const cost = k => JGU.leoCostKyosei({ kind: '放デイ' }, days.map((d, i) => ({ day: d, status: '出席', start: '14:00', end: '17:00', pick: true, drop: !!(i % 2), holiday: false, absent_support: false }))).cost;
let jippi = [{ ym: YM, child: '児童A', guardian: null, lunch: 300, snack: 0, burden: 0, adjust_yen: 0, pay_link: 'https://square.link/u/demo', pay_link_amount: 300, sent: false },
  { ym: YM, child: '児童C', guardian: null, lunch: 0, snack: 100, burden: 7000, burden_manual: true, adjust_yen: 0, pay_link: null, pay_link_amount: null, sent: false },
  { ym: YM, child: '児童E', guardian: null, lunch: 0, snack: 50, burden: 0, adjust_yen: 0, pay_link: null, pay_link_amount: null, sent: false }];
const writes = [];
(async () => {
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const dialogs = [], p = await br.newPage(); await p.setViewport({ width: 1200, height: 900 });
  p.on('pageerror', e => { console.log('PAGEERROR', e.message); fails++; });
  p.on('dialog', async d => { dialogs.push(d.message()); await d.accept(); });
  await p.setRequestInterception(true);
  const T = { leo_children: kids, leo_jg_kanri: kanri, leo_jg_result: results, leo_jg_kanri_month: kmonth, leo_nikki: nikki, leo_jisseki: [], leo_day_flags: [] };
  p.on('request', req => {
    const u = req.url(); if (!u.startsWith(SB)) return req.continue();
    const hdr = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, json = (b, s = 200) => req.respond({ status: s, contentType: 'application/json', headers: hdr, body: JSON.stringify(b) });
    if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers: hdr });
    const url = new URL(u), path = url.pathname.replace('/rest/v1/', '');
    if (path === 'staff_profiles') return json(url.search.includes('nikki_name') ? [{ nikki_name: '見本 職員' }] : [{ duty: '児発管' }]);
    if (req.method() === 'PATCH' && path === 'leo_jippi') { const b = JSON.parse(req.postData()), c = decodeURIComponent(url.searchParams.get('child')).replace(/^eq\./, ''); jippi.filter(r => r.child === c).forEach(r => Object.assign(r, b)); writes.push(['PATCH', c, b]); return req.respond({ status: 204, headers: hdr }); }
    if (req.method() === 'POST' && path === 'leo_jippi') { const b = JSON.parse(req.postData()); b.forEach(r => jippi.push(Object.assign({ pay_link: null, pay_link_amount: null, sent: false, adjust_yen: 0 }, r))); writes.push(['POST', req.headers()['prefer'], b]); return req.respond({ status: 201, headers: hdr }); }
    if (req.method() !== 'GET') return json([]);
    if (path === 'leo_jippi') return json(jippi.slice().sort((a, b) => a.child.localeCompare(b.child)));
    if (T[path]) { let rows = T[path]; for (const [k, v] of url.searchParams) { const m = v.match(/^(eq|gte|lte)\.(.*)$/); if (m && rows[0] && k in rows[0]) rows = rows.filter(r => m[1] === 'eq' ? String(r[k]) === m[2] : m[1] === 'gte' ? r[k] >= m[2] : r[k] <= m[2]); } return json(rows); }
    return json([]);
  });
  await p.evaluateOnNewDocument(() => localStorage.setItem('sess', JSON.stringify({ token: 'fake', refresh: 'fake', email: 't@example.com', role: '事務', exp: Date.now() + 3600e3 })));
  await p.goto(BASE + 'index.html#leo/jippi', { waitUntil: 'networkidle0' }); await sleep(400);
  await p.evaluate(() => { JI_MONTH = '2026-11'; return renderLeoView('jippi'); }); await sleep(1000);
  const c = await p.evaluate(() => JI_CALC), c0 = cost();
  ok(c['児童A'].amount === 3100 && c['児童A'].group === 'A', 'レオ管理：結果票のレオの管理後（3,100円）');
  ok(c['児童B'].amount === 1200 && c['児童B'].group === 'B', '他所管理：管理結果のレオの負担額（1,200円）');
  ok(c['児童C'].amount === Math.min(Math.floor(c0 / 10), 37200) && c['児童C'].cost === c0, `管理なし：総費用額 ${c0}円の1割`);
  ok(c['児童D'].amount === 0 && c['児童D'].group === 'mushouka', '無償化：0円');
  ok(c['児童E'].amount === null && c['児童E'].state === 'wait', 'レオ管理で結果票なし：入れない');
  ok(await p.$eval('body', b => b.textContent.includes('計算した利用料を入れる') && b.textContent.includes('利用料だけの児童')), '画面：ボタンと「利用料だけの児童」が出る');
  ok(await p.$eval('body', b => b.textContent.includes('手で入れた額（7,000円）が計算')), '画面：手で入れた額が計算と違うと注意が出る');
  await p.evaluate(() => jiFill()); await sleep(1200);
  const A = jippi.find(r => r.child === '児童A'), C = jippi.find(r => r.child === '児童C'), E = jippi.find(r => r.child === '児童E'), B = jippi.find(r => r.child === '児童B'), Dk = jippi.find(r => r.child === '児童D');
  ok(A.burden === 3100 && A.burden_manual === false && A.burden_source.includes('結果票'), '行あり・手入力でない：計算した額と根拠が入る');
  ok(A.pay_link === 'https://square.link/u/demo' && A.pay_link_amount === 300 && !('pay_link' in writes.find(w => w[1] === '児童A')[2]), '支払いリンクは変えない（古い警告のまま）');
  ok(C.burden === 7000 && C.burden_manual === true, '手で入れた額は上書きしない');
  ok(E.burden === 0, '結果票待ちの人には入れない');
  ok(B && B.burden === 1200 && B.lunch === 0 && B.snack === 0 && B.burden_manual === false, '行がない児童：行を作る（お昼・おやつは0）');
  ok(!Dk, '無償化（0円）で行がない児童には行を作らない');
  const post = writes.find(w => w[0] === 'POST'); ok(post && /ignore-duplicates/.test(post[1]), '行の作成は重複を無視する指定（お昼・おやつの取り込みと競合しても上書きしない）');
  ok(dialogs.length === 1 && dialogs[0].includes('支払いリンクは変わりません'), '確認のあとで実行する');
  ok(await p.$eval('body', b => b.textContent.includes('利用料の計算：3,100円') && b.textContent.includes('古くなった') || b.textContent.includes('3,100円のときのリンク') || b.textContent.includes('300円のときのリンク')), '画面：古いリンクの警告は残る');
  const n = writes.length; await p.evaluate(() => jiFill()); await sleep(500);
  ok(writes.length === n && dialogs.length === 1, '2回目は何も書かない');
  // 手で直すと印がつく
  await p.evaluate(() => { const i = JI_ROWS.findIndex(r => r.child === '児童A'); const e = document.getElementById('jb' + i); e.value = '1000'; return jiBurden(i); }); await sleep(800);
  const A2 = jippi.find(r => r.child === '児童A'); ok(A2.burden === 1000 && A2.burden_manual === true && A2.burden_source === null, '手で直すと burden_manual=true になる');
  await br.close(); if (fails) { console.error(fails + '件失敗'); process.exit(1); } console.log('leo_jippi_burden_ui_test: ok');
})();
