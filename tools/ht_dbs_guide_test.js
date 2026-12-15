// node tools/ht_dbs_guide_test.js
// T10（こども性暴力防止法 従事者研修）の画面確認。ログインも提出もしない。Supabase はローカルで模す（tools/ht_dbs_fixture.json は T10 の行の写し）。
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
function rowsFor(url) {
  const u = decodeURIComponent(url);
  if (u.includes('/rpc/ht_my_staff')) return staff;
  if (u.includes('/rpc/')) return false;
  if (u.includes('ht_offices_t')) return office;
  if (u.includes('ht_staff')) return staff;
  if (u.includes('ht_trainings')) return [fx.tr];
  if (u.includes('ht_materials')) return fx.mat;
  if (u.includes('ht_question_keys')) return [];
  if (u.includes('ht_questions')) return fx.qs;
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
  await page.setRequestInterception(true);
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS' };
  page.on('request', req => {
    const url = req.url();
    if (!url.includes('supabase.co')) { req.continue(); return; }
    if (req.method() === 'OPTIONS') { req.respond({ status: 204, headers: cors }); return; }
    req.respond({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(rowsFor(url)) });
  });
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('sess', JSON.stringify({ token: 'e30.e30.e30', refresh: '', email: 'viewer@example.invalid', role: '職員', exp: Date.now() + 3600e3 }));
  });
  await page.goto('http://127.0.0.1:' + PORT + '/index.html#ht/train/T10', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#htguide', { timeout: 10000 });
  const g = await page.evaluate(() => ({ text: document.querySelector('#htguide').innerText, links: [...document.querySelectorAll('#htguide a')].map(a => a.href + ' | ' + a.innerText) }));
  console.log(g.text);
  ok(g.text.includes('こども性暴力防止法（日本版DBS）従事者研修のやり方'), '案内の見出し');
  ok(g.links[0] && g.links[0].startsWith('https://youtu.be/tK5ZpsTwRs0') && g.links[0].includes('① 要点動画を見る（約17分）'), '主教材は要点動画（約17分）が先頭');
  ok(g.links.some(l => l.includes('playlist?list=PLlQ7HtehdR3Lw0MnIF2kMrT-MrxcABcQr') && l.includes('標準版（全編）')), '標準版（全編）が参考で出る');
  ok(g.links.some(l => l.includes('f8cZVUe6zYo')), '説明会ライブが参考で出る');
  ok(g.text.includes('② テストを受ける'), 'テストのボタンがある');
  await page.screenshot({ path: path.join(OUT, 'ht-dbs-guide.png') });
  await page.evaluate(() => [...document.querySelectorAll('#htguide button')].find(b => b.textContent.includes('テストを受ける')).click());
  await page.waitForSelector('#qz_ok');
  const n = await page.evaluate(() => document.querySelectorAll('.htm p b').length);
  const qt = await page.evaluate(() => document.querySelector('.htm').innerText);
  ok(qt.includes('問10．'), '10問が出る');
  ok(qt.includes('従事者研修'), 'テストの見出し');
  await page.screenshot({ path: path.join(OUT, 'ht-dbs-quiz.png'), fullPage: true });
  await br.close(); server.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();
