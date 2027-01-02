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
      const who = [...document.querySelectorAll('h3.nx')].find(x => x.textContent === '中村友香担当');
      const rows = who ? [...who.parentElement.querySelectorAll('.who-rows .grid')].map(g => [...g.querySelectorAll('a.tile')].map(a => a.getAttribute('href'))) : [];
      return {
        tableUnderCal: !!(cal && cal.nextElementSibling && cal.nextElementSibling.querySelector && cal.nextElementSibling.querySelector('table.mc-t')),
        mealBtn: !!document.querySelector('a[href="#leo/mealcount"]'),
        ayaBtn: !!document.querySelector('a[href="#leo/aya"]'),
        rows,
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      };
    });
    ok(!h.tableUnderCal, 'カレンダーの下に食事人数の表を置かない');
    ok(h.mealBtn && h.ayaBtn, 'ゆか先生の担当欄に食事人数とあや先生');
    ok(h.scroll <= h.client + 1, 'ホーム横スクロールなし');
    ok((h.rows[0] || []).join('|') === '#leo/yotei|#leo/mealcount|#leo/aya|#leo/master|#leo/sougei_staff|#leo/jukyusha', '1行目の並び ' + (h.rows[0] || []).join('|'));
    ok((h.rows[1] || []).join('|') === '#leo/check|#leo/jidobetsu|#leo/jippi|#leo/plan|#leo/monitoring|#leo/kinkyu', '2行目の並び ' + (h.rows[1] || []).join('|'));
    await home.click('a[href="#leo/mealcount"]');
    await sleep(700);
    const opened = await home.evaluate(() => {
      const kid = document.querySelector('.mc-k');
      const adult = document.querySelector('.mc-a');
      const d8 = [...document.querySelectorAll('table.mc-t td')].find(td => (td.querySelector('b') || {}).textContent === '8');
      return {
        title: (document.querySelector('.mc-h') || {}).textContent || '',
        kid: kid ? getComputedStyle(kid).color : '',
        adult: adult ? getComputedStyle(adult).color : '',
        d8: d8 ? d8.innerText.replace(/\s+/g, ' ').trim() : '',
      };
    });
    ok(opened.title.includes('2027年1月'), 'ボタンから食事人数の表を開く');
    ok(opened.kid === opened.adult && /rgb\(51,\s*51,\s*51\)/.test(opened.kid), '子どもの数字は黒 ' + opened.kid);
    ok(opened.d8 === '8 子ども 3 おとな 3', '1/8 ' + opened.d8);
    await home.close();
    const other = await (await br.createBrowserContext()).newPage();
    await other.setViewport({ width: 640, height: 980 });
    await other.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&name=${encodeURIComponent('中村文')}#leo`, { waitUntil: 'networkidle2' });
    await sleep(700);
    const oth = await other.evaluate(() => ({ meal: !!document.querySelector('a[href="#leo/mealcount"]'), aya: !!document.querySelector('a[href="#leo/aya"]'), photo: !!document.querySelector('a[href="#leo/sougei_staff"]'), mealText: document.body.innerText.includes('食事人数') }));
    ok(!oth.meal && !oth.mealText && !oth.photo, 'あや先生のホームに食事人数と顔写真は出さない');
    ok(oth.aya, 'あや先生のホームにあや先生ボタンを出す');
    await other.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&name=${encodeURIComponent('中村文')}#leo/mealcount`, { waitUntil: 'networkidle2' });
    await sleep(500);
    ok(await other.evaluate(() => document.body.innerText.includes('中村友香だけ') && !document.querySelector('table.mc-t')), 'ほかの職員は食事人数の画面を開けない');
    await other.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&name=${encodeURIComponent('中村文')}#leo/aya`, { waitUntil: 'networkidle2' });
    await sleep(400);
    const ayaView = await other.evaluate(() => ({ table: document.body.innerText.includes('6月25日'), carry: document.body.innerText.includes('前年の残り'), edit: [...document.querySelectorAll('button')].some(b => b.textContent === '直す'), note: document.body.innerText.includes('使った時間は') || document.body.innerText.includes('見るだけです'), scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
    ok(ayaView.table && !ayaView.edit, 'あや先生は表を見られるが直せない');
    ok(ayaView.carry, '前年の残りを出す');
    ok(!ayaView.note, 'あや先生の表の上に説明文を出さない');
    ok(ayaView.scroll <= ayaView.client + 1, 'あや先生の画面は横スクロールなし');
    const stranger = await (await br.createBrowserContext()).newPage();
    await stranger.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&name=${encodeURIComponent('齊藤連')}#leo/aya`, { waitUntil: 'networkidle2' });
    await sleep(400);
    ok(await stranger.evaluate(() => document.body.innerText.includes('中村友香と中村文だけ') && !document.body.innerText.includes('6月25日')), 'ほかの職員はあや先生の画面を開けない');
    await stranger.close();
    await other.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&name=${encodeURIComponent('中村文')}#leo/sougei_staff`, { waitUntil: 'networkidle2' });
    await sleep(500);
    ok(await other.evaluate(() => document.body.innerText.includes('権限がありません') && !document.querySelector('.ssp-tbl')), 'ほかの職員は顔写真の画面を開けない');
    await other.close();
    for (const office of ['kintoun', 'chamu']) {
      const p = await (await br.createBrowserContext()).newPage();
      await p.setViewport({ width: 640, height: 900 });
      await p.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&name=${encodeURIComponent('中村友香')}#${office}`, { waitUntil: 'networkidle2' });
      await sleep(600);
      const shown = await p.evaluate(() => !!document.querySelector('a[href="#leo/mealcount"], a[href="#leo/aya"]') || document.body.innerText.includes('食事人数') || document.body.innerText.includes('あや先生'));
      ok(!shown, office + ' に食事人数とあや先生を出さない');
      await p.close();
    }
  } finally {
    await br.close();
    server.close();
  }
  if (fails) { console.log('leo_mealcount_ui_test: ' + fails + ' failed'); process.exit(1); }
  console.log('leo_mealcount_ui_test: ok');
})().catch(e => { console.error(e); process.exit(1); });
