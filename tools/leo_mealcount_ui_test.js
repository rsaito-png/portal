// 食事人数カレンダー。520/640で横スクロールなし、2027年1月の人数、ホームにボタンなし。
// node tools/leo_mealcount_ui_test.js
const puppeteer = require('puppeteer-core');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 8108;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(ROOT, u === '/' ? 'index.html' : u.replace(/^\//, ''));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('no'); return; }
  const ext = path.extname(file);
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
  res.writeHead(200, { 'content-type': types[ext] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});
const EXPECT = {
  4: '子ども 1 おとな 2', 5: 'おとな 1', 6: '子ども 1 おとな 2', 7: '子ども 1 おとな 2', 8: '子ども 3 おとな 3',
  12: 'おとな 1', 13: '子ども 1 おとな 2', 14: 'おとな 1', 15: '子ども 1 おとな 2',
  18: '子ども 2 おとな 2', 19: '子ども 1 おとな 1', 20: '子ども 1 おとな 2', 21: 'おとな 1', 22: '子ども 1 おとな 2',
  25: '子ども 2 おとな 2', 26: 'おとな 1', 27: '子ども 1 おとな 2', 28: 'おとな 1', 29: '子ども 1 おとな 2',
};
(async () => {
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const br = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  try {
    for (const w of [520, 640]) {
      const p = await (await br.createBrowserContext()).newPage();
      p.on('pageerror', e => { console.log('PAGEERROR', e.message); fails++; });
      await p.setViewport({ width: w, height: 1100 });
      await p.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&month=2027-01&name=${encodeURIComponent('中村友香')}&duty=${encodeURIComponent('児発管')}#leo/mealcount`, { waitUntil: 'networkidle2' });
      await sleep(700);
      const st = await p.evaluate(() => {
        const cells = {};
        document.querySelectorAll('table.mc-t td.mc-open, table.mc-t td.mc-closed').forEach(td => {
          const n = +(td.querySelector('b') || {}).textContent;
          cells[n] = td.innerText.replace(/\s+/g, ' ').trim();
        });
        const wrap = [...document.querySelectorAll('.mc-k, .mc-a')].some(el => el.scrollWidth > el.clientWidth + 1);
        return {
          title: (document.querySelector('.mc-h') || {}).textContent || '',
          scroll: document.documentElement.scrollWidth,
          client: document.documentElement.clientWidth,
          wrap,
          cells,
        };
      });
      ok(st.title.includes('2027年1月'), w + ' 2027年1月を出す');
      ok(st.scroll <= st.client + 1, w + ' 横スクロールなし ' + st.scroll + '/' + st.client);
      ok(!st.wrap, w + ' 子ども・おとなの行がマスからはみ出さない');
      for (let d = 1; d <= 31; d++) {
        const got = (st.cells[d] || '').replace(/^\d+\s*/, '');
        if (EXPECT[d]) ok(got === EXPECT[d], w + ' 1/' + d + ' ' + got);
        else ok(!got, w + ' 1/' + d + ' 空欄');
      }
      await p.click('button[aria-label="次の月"]');
      await sleep(300);
      const feb = await p.evaluate(() => (document.querySelector('.mc-h') || {}).textContent || '');
      ok(feb.includes('2027年2月'), w + ' 月を切り替えられる');
      await p.close();
    }
    const home = await (await br.createBrowserContext()).newPage();
    await home.setViewport({ width: 640, height: 1400 });
    await home.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&month=2027-01&name=${encodeURIComponent('中村友香')}&duty=${encodeURIComponent('児発管')}#leo`, { waitUntil: 'networkidle2' });
    await sleep(900);
    const h = await home.evaluate(() => {
      const cal = document.getElementById('leo_home_cal');
      const box = document.getElementById('leo_home_mealcount');
      const table = box && box.querySelector('table.mc-t');
      const kid = box && box.querySelector('.mc-k');
      const adult = box && box.querySelector('.mc-a');
      const d8 = box && [...box.querySelectorAll('td')].find(td => (td.querySelector('b') || {}).textContent === '8');
      return {
        meal: !!(box && box.innerText.includes('食事人数')),
        href: !!document.querySelector('a[href="#leo/mealcount"]'),
        afterCal: !!(cal && box && cal.nextElementSibling === box),
        table: !!table,
        kidColor: kid ? getComputedStyle(kid).color : '',
        adultColor: adult ? getComputedStyle(adult).color : '',
        d8: d8 ? d8.innerText.replace(/\s+/g, ' ').trim() : '',
        note: document.body.innerText.includes('見本です。ホームのボタンはまだ置いていません') || document.body.innerText.includes('子どもは11:00〜13:00にいる利用の子です'),
      };
    });
    ok(h.meal && h.table && h.afterCal, 'ゆか先生のレオホームでカレンダーのすぐ下に食事人数の表');
    ok(!h.href, '食事人数の新しいボタンは置かない');
    ok(h.kidColor === h.adultColor && /rgb\(51,\s*51,\s*51\)/.test(h.kidColor), '子どもの数字はおとなと同じ黒 ' + h.kidColor);
    ok(h.d8 === '8 子ども 3 おとな 3', 'ホームの1/8 ' + h.d8);
    ok(!h.note, '説明文は出さない');
    await home.close();
    const other = await (await br.createBrowserContext()).newPage();
    await other.setViewport({ width: 640, height: 980 });
    await other.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&name=${encodeURIComponent('中村文')}#leo`, { waitUntil: 'networkidle2' });
    await sleep(700);
    const oth = await other.evaluate(() => ({ meal: document.body.innerText.includes('食事人数'), box: !!document.getElementById('leo_home_mealcount'), table: !!document.querySelector('table.mc-t') }));
    ok(!oth.meal && !oth.box && !oth.table, 'ほかのレオ職員のホームに食事人数を出さない');
    await other.close();
    for (const office of ['kintoun', 'chamu']) {
      const p = await (await br.createBrowserContext()).newPage();
      await p.setViewport({ width: 640, height: 900 });
      await p.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&name=${encodeURIComponent('中村友香')}#${office}`, { waitUntil: 'networkidle2' });
      await sleep(600);
      const shown = await p.evaluate(() => document.body.innerText.includes('食事人数') || !!document.querySelector('table.mc-t') || !!document.getElementById('leo_home_mealcount'));
      ok(!shown, office + ' に食事人数を出さない');
      await p.close();
    }
  } finally {
    await br.close();
    server.close();
  }
  if (fails) { console.log('leo_mealcount_ui_test: ' + fails + ' failed'); process.exit(1); }
  console.log('leo_mealcount_ui_test: ok');
})().catch(e => { console.error(e); process.exit(1); });
