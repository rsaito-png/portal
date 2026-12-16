// node tools/ht_dbs_guide_test.js
// T10（こども性暴力防止法 従事者研修）の画面確認。2026-12-16 からテストなし・見るだけで受講済み。
// ログインも本番への提出もしない。Supabase はローカルで模す（tools/ht_dbs_fixture.json は T10 の行の写し）。
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const PORT = 8099;
const OUT = process.env.OUT || '/tmp/ht-dbs';
fs.mkdirSync(OUT, { recursive: true });
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'ht_dbs_fixture.json'), 'utf8'));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const office = [{ id: 'leo', name: 'レオ', types: ['児童発達支援・放課後等デイサービス'], sort: 1, note: '', start_date: null }];
const staff = [{ id: 'S9001', name: '見本 花子', kana: 'ミホン ハナコ', email: 'viewer@example.invalid', main_office: 'leo', sub_offices: [], employment: '常勤', job: '児童指導員', hired: null, status: '在籍', retired: null, note: null }];
const t01 = Object.assign({}, fx.tr, { id: 'T01', name: '虐待防止研修（見本）', months: [11] });
const m01 = Object.assign({}, fx.mat[0], { id: 'T01-01', training_id: 'T01' });
const q01 = (fx.qs || []).slice(0, 2).map(q => Object.assign({}, q, { training_id: 'T01' }));
let records = [];
const calls = [];
function rowsFor(url) {
  const u = decodeURIComponent(url);
  if (u.includes('/rpc/ht_my_staff')) return staff;
  if (u.includes('/rpc/ht_mark_own_watched')) { records = [{ id: 'R-TEST', fy: 2026, training_id: 'T10', training_name: fx.tr.name, staff_id: 'S9001', staff_name: '見本 花子', offices: ['leo'], rate: null, passed: '参加', source: 'ポータル', evidence: 'ポータル（本人確認あり）', taken_at: new Date().toISOString(), confirmed_at: null }]; return { id: 'R-TEST', passed: '参加', already: false }; }
  if (u.includes('/rpc/')) return false;
  if (u.includes('ht_offices_t')) return office;
  if (u.includes('ht_staff')) return staff;
  if (u.includes('ht_trainings')) return [t01, fx.tr];
  if (u.includes('ht_materials')) return fx.mat.concat([m01]);
  if (u.includes('ht_question_keys')) return [];
  if (u.includes('ht_questions')) return (fx.qs || []).concat(q01);
  if (u.includes('ht_records')) return records;
  if (u.includes('ht_settings')) return [{ key: '法人名', value: '見本法人' }];
  if (u.includes('ht_access')) return [{ email: 'viewer@example.invalid', office_id: 'leo', can_edit: false, note: '' }];
  return [];
}
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(ROOT, rel === '/' ? 'index.html' : rel.replace(/^\//, ''));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('no'); return; }
  const ext = path.extname(file);
  res.writeHead(200, { 'content-type': ext === '.html' ? 'text/html; charset=utf-8' : ext === '.js' ? 'text/javascript; charset=utf-8' : 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});
(async () => {
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const page = await br.newPage();
  await page.setViewport({ width: 1100, height: 2200 });
  page.on('pageerror', e => { console.log('PAGEERROR', e.message); fails++; });
  page.on('dialog', async d => { calls.push('dialog:' + d.message()); await d.accept(); });
  await page.setRequestInterception(true);
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS' };
  page.on('request', req => {
    const url = req.url();
    if (!url.includes('supabase.co')) { req.continue(); return; }
    if (req.method() === 'OPTIONS') { req.respond({ status: 204, headers: cors }); return; }
    if (req.method() === 'POST') calls.push(url.split('/rest/v1/')[1] + ' ' + (req.postData() || ''));
    req.respond({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(rowsFor(url)) });
  });
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('sess', JSON.stringify({ token: 'e30.e30.e30', refresh: '', email: 'viewer@example.invalid', role: '職員', exp: Date.now() + 3600e3 }));
  });
  await page.goto('http://127.0.0.1:' + PORT + '/index.html#ht/train/T10', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#htguide', { timeout: 10000 });
  const g = await page.evaluate(() => ({ text: document.querySelector('#htguide').innerText, links: [...document.querySelectorAll('#htguide a')].map(a => a.href + ' | ' + a.innerText),
    row10: (document.querySelector('#httr_T10') || {}).innerText || '', row01: (document.querySelector('#httr_T01') || {}).innerText || '' }));
  console.log(g.text);
  ok(g.text.includes('こども性暴力防止法（日本版DBS）従事者研修のやり方'), '案内の見出し');
  ok(g.links[0] && g.links[0].startsWith('https://youtu.be/tK5ZpsTwRs0') && g.links[0].includes('① 要点動画を見る（約17分）'), '主教材は要点動画（約17分）が先頭');
  ok(g.links.some(l => l.includes('playlist?list=PLlQ7HtehdR3Lw0MnIF2kMrT-MrxcABcQr') && l.includes('標準版（全編）')), '標準版（全編）が参考で出る');
  ok(g.links.some(l => l.includes('f8cZVUe6zYo')), '説明会ライブが参考で出る');
  ok(g.text.includes('② 視聴しました（受講済みにする）'), '視聴ボタンがある');
  ok(!g.text.includes('テストを受ける'), '案内にテストのボタンがない');
  ok(g.row10.includes('視聴しました（受講済みにする）') && !g.row10.includes('テストを受ける'), 'T10 の行は視聴ボタン');
  ok(g.row01.includes('テストを受ける'), 'T01 の行はこれまでどおりテスト');
  await page.screenshot({ path: path.join(OUT, 'ht-dbs-guide.png') });
  await page.evaluate(() => [...document.querySelectorAll('#htguide button')].find(b => b.textContent.includes('視聴しました')).click());
  await new Promise(r => setTimeout(r, 1500));
  console.log(calls.join('\n'));
  ok(calls.some(c => c.startsWith('rpc/ht_mark_own_watched') && c.includes('"p_training_id":"T10"')), '視聴ボタンで ht_mark_own_watched(T10) を呼ぶ');
  ok(!calls.some(c => c.includes('ht_submit_own_quiz')), 'テスト提出は呼ばない');
  ok(!(await page.$('#qz_ok')), 'テスト画面は開かない');
  const after = await page.evaluate(() => (document.querySelector('#htguide') || {}).innerText || '');
  console.log(after);
  ok(after.includes('受講済みです'), '押したあと受講済みと出る');
  ok(!after.includes('② 視聴しました'), '受講済みなら視聴ボタンは出ない');
  await page.screenshot({ path: path.join(OUT, 'ht-dbs-done.png') });
  await page.goto('http://127.0.0.1:' + PORT + '/index.html#ht/train/T01', { waitUntil: 'domcontentloaded' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#htguide', { timeout: 10000 });
  const g1 = await page.evaluate(() => document.querySelector('#htguide').innerText);
  ok(g1.includes('② テストを受ける'), 'T01 の案内はこれまでどおりテスト');
  await br.close(); server.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();
