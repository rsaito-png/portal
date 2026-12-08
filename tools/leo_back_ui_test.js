// 「← もどる」ボタン：実績記録（児童別）→日誌→もどる で、同じ子・同じ月・スクロール位置に戻る。直接開いたときは出ない。
// node tools/leo_back_ui_test.js  （puppeteer-core と /usr/bin/google-chrome が要る）
const puppeteer = require('puppeteer-core');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 8097;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(ROOT, u === '/' ? 'index.html' : u.replace(/^\//, ''));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('no'); return; }
  const ext = path.extname(file);
  res.writeHead(200, { 'content-type': ext === '.html' ? 'text/html; charset=utf-8' : ext === '.js' ? 'text/javascript; charset=utf-8' : ext === '.css' ? 'text/css; charset=utf-8' : 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});
(async () => {
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  try {
    for (const w of [520, 640]) {
      const p = await (await br.createBrowserContext()).newPage();
      p.on('pageerror', e => { console.log('PAGEERROR', e.message); fails++; });
      await p.setViewport({ width: w, height: 900 });
      await p.goto(`http://127.0.0.1:${PORT}/index.html?demo=1#leo/jidobetsu`, { waitUntil: 'networkidle2' });
      await sleep(1500);
      ok(!(await p.$('#leo_back_btn')), w + ' 直接開いたときは「もどる」を出さない');
      await p.evaluate(() => { const s = [...document.querySelectorAll('select')].find(s => /jdPick/.test(s.getAttribute('onchange') || '')); s.value = [...s.options].map(o => o.value).filter(v => v).pop(); s.dispatchEvent(new Event('change')); });
      await sleep(1500);
      await p.evaluate(() => window.scrollTo(0, 300)); await sleep(300);
      const before = await p.evaluate(() => ({ c: JD_CHILD, m: JD_MONTH, y: Math.round(scrollY) }));
      await p.evaluate(() => [...document.querySelectorAll('a.jd-daylink')].pop().click());
      await sleep(2000);
      const mid = await p.evaluate(() => {
        const b = document.getElementById('leo_back_btn'), leo = [...document.querySelectorAll('#view button.back')].find(x => /レオへ/.test(x.textContent));
        const rb = b && b.getBoundingClientRect(), rl = leo && leo.getBoundingClientRect();
        return { hash: location.hash, has: !!b, next: !!(b && leo && b.previousElementSibling === leo), same: !!(rb && rl && Math.abs(rb.top - rl.top) < 4), over: document.documentElement.scrollWidth > innerWidth, text: document.body.innerText };
      });
      ok(mid.hash.startsWith('#leo/nikki') && mid.has && mid.next && mid.same, w + ' 日誌に「レオへ」の横へ「もどる」が出る');
      ok(!mid.over, w + ' 横にはみ出さない');
      ok(!mid.text.includes('の日誌を開いています') && !mid.text.includes('その日全体の記録です'), w + ' 日誌の説明文は出ない');
      await p.click('#leo_back_btn'); await sleep(2500);
      const after = await p.evaluate(() => ({ h: location.hash, c: JD_CHILD, m: JD_MONTH, y: Math.round(scrollY), has: !!document.getElementById('leo_back_btn') }));
      ok(after.h === '#leo/jidobetsu' && after.c === before.c && after.m === before.m, w + ' もどると同じ子・同じ月の実績記録 ' + JSON.stringify(after));
      ok(Math.abs(after.y - before.y) < 40, w + ' スクロール位置も戻る ' + before.y + '→' + after.y);
      ok(!after.has, w + ' 元の画面にはもどる先がないので出ない');
      await p.close();
    }
  } finally { await br.close(); server.close(); }
  console.log(fails ? fails + ' 件失敗' : 'leo_back_ui_test ok');
  process.exit(fails ? 1 : 0);
})();
