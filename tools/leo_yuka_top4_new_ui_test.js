// 中村友香のレオホームだけ、星心会ニュースと会長からひとことの左上に New。開いたら消え、新しい内容でまた付く。
// node tools/leo_yuka_top4_new_ui_test.js
const puppeteer = require('puppeteer-core');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 8099;
const SHOT = process.env.LEO_NEW_SHOT_DIR || '';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const newsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'seishinkai_news.json'), 'utf8'));
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(ROOT, u === '/' ? 'index.html' : u.replace(/^\//, ''));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('no'); return; }
  const ext = path.extname(file);
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png' };
  res.writeHead(200, { 'content-type': types[ext] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});
const yukaUrl = `http://127.0.0.1:${PORT}/index.html?demo=1&name=${encodeURIComponent('中村友香')}&duty=${encodeURIComponent('児発管')}#leo`;
async function badges(p) {
  return p.evaluate(() => {
    const news = document.querySelector('.leo-top4 a[href="#sknews"] .leo-top4-new');
    const chair = document.querySelector('.leo-top4 a[href="#hitokoto"] .leo-top4-new');
    const box = el => {
      if (!el || el.hidden) return null;
      const r = el.getBoundingClientRect();
      const btn = el.closest('.leo-top4-btn').getBoundingClientRect();
      return { t: (el.textContent || '').trim(), x: Math.round(r.left), y: Math.round(r.top), btnX: Math.round(btn.left), btnY: Math.round(btn.top), leftish: r.left - btn.left < 12, topish: r.top - btn.top < 12 };
    };
    const btns = [...document.querySelectorAll('.leo-top4 .leo-top4-btn')];
    const boxes = btns.map(b => { const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.top) }; });
    return {
      news: box(news),
      chair: box(chair),
      newsHidden: !news || news.hidden,
      chairHidden: !chair || chair.hidden,
      n: btns.length,
      same: boxes.length === 4 && boxes.every(b => Math.abs(b.w - boxes[0].w) <= 1 && Math.abs(b.h - boxes[0].h) <= 1),
      oneRow: boxes.every((b, i) => i === 0 || Math.abs(b.y - boxes[0].y) <= 2),
      over: document.documentElement.scrollWidth > innerWidth + 1,
      title: ((document.querySelector('.leo-head-left h3') || {}).textContent || '').trim(),
      clock: ((document.getElementById('pl_clock') || {}).textContent || '').trim(),
      icons: btns.map(b => ((b.querySelector('.leo-top4-ico') || {}).textContent || '').trim()).join('|'),
      seen: localStorage.getItem('leoTop4Seen:中村友香'),
    };
  });
}
(async () => {
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  try {
    for (const w of [520, 640, 900]) {
      const ctx = await br.createBrowserContext();
      const p = await ctx.newPage();
      p.on('pageerror', e => { console.log('PAGEERROR', e.message); fails++; });
      await p.setViewport({ width: w, height: 980 });
      await p.goto(yukaUrl, { waitUntil: 'networkidle2' });
      await sleep(1600);
      const first = await badges(p);
      ok(first.n === 4 && first.title === 'レオ' && first.icons === '📰|👑|⏰|📣' && first.clock, w + ' 4ボタン・見出し・アイコン・時刻は残す ' + JSON.stringify({ title: first.title, icons: first.icons, clock: first.clock }));
      ok(first.news && first.news.t === 'New' && first.chair && first.chair.t === 'New', w + ' 初回はニュースとひとことに New ' + JSON.stringify({ news: first.news, chair: first.chair }));
      ok(first.news && first.news.leftish && first.news.topish && first.chair && first.chair.leftish && first.chair.topish, w + ' New はボタンの左上');
      ok(first.same && first.oneRow && !first.over, w + ' 同じ大きさ・横一列・横スクロールなし');
      if (SHOT) {
        fs.mkdirSync(SHOT, { recursive: true });
        await p.screenshot({ path: path.join(SHOT, 'yuka_leo_new_' + w + '.png'), fullPage: false });
      }

      await p.click('.leo-top4 a[href="#sknews"]');
      await sleep(1400);
      await p.goto(yukaUrl, { waitUntil: 'networkidle2' });
      await sleep(1400);
      const afterNews = await badges(p);
      ok(afterNews.newsHidden && afterNews.chair && afterNews.chair.t === 'New', w + ' ニュースを開くとニュースの New だけ消える ' + JSON.stringify(afterNews));

      await p.click('.leo-top4 a[href="#hitokoto"]');
      await sleep(1400);
      await p.goto(yukaUrl, { waitUntil: 'networkidle2' });
      await sleep(1400);
      const afterBoth = await badges(p);
      ok(afterBoth.newsHidden && afterBoth.chairHidden, w + ' ひとことも開くと両方の New が消える');
      ok(afterBoth.same && afterBoth.oneRow && !afterBoth.over, w + ' 開いたあとも4ボタンの並びは崩れない');
      if (SHOT && w === 640) {
        const cleared = await ctx.newPage();
        await cleared.setViewport({ width: w, height: 980 });
        await cleared.goto(yukaUrl, { waitUntil: 'networkidle2' });
        await sleep(1400);
        await cleared.screenshot({ path: path.join(SHOT, 'yuka_leo_new_cleared_640.png'), fullPage: false });
        await cleared.close();
      }

      await p.evaluate((cur) => {
        const seen = JSON.parse(localStorage.getItem('leoTop4Seen:中村友香') || '{}');
        seen.news = '1999-01-01|古い号';
        seen.chair = '1999-01-01|古いひとこと';
        localStorage.setItem('leoTop4Seen:中村友香', JSON.stringify(seen));
        void cur;
      }, newsJson);
      await p.reload({ waitUntil: 'networkidle2' });
      await sleep(1400);
      const again = await badges(p);
      ok(again.news && again.news.t === 'New' && again.chair && again.chair.t === 'New', w + ' 保存より新しい内容ならまた New');
      await ctx.close();
    }

    const other = await (await br.createBrowserContext()).newPage();
    await other.setViewport({ width: 640, height: 900 });
    await other.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&name=${encodeURIComponent('中村文')}#leo`, { waitUntil: 'networkidle2' });
    await sleep(1400);
    const o = await other.evaluate(() => ({ top4: !!document.querySelector('.leo-top4'), neu: !!document.querySelector('.leo-top4-new'), folders: !!document.querySelector('.leo-folder'), title: ((document.querySelector('#view h3') || {}).textContent || '') }));
    ok(!o.top4 && !o.neu && o.folders, 'ほかのレオ職員のホームは4ボタンも New もなし');
    ok(o.title.includes('レオ（児発・放デイ）'), 'ほかのレオ職員の見出しは（児発・放デイ）を残す');
    if (SHOT) {
      fs.mkdirSync(SHOT, { recursive: true });
      await other.screenshot({ path: path.join(SHOT, 'other_leo_staff_unchanged_640.png'), fullPage: false });
    }
    await other.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&name=${encodeURIComponent('中村友香')}#chamu`, { waitUntil: 'networkidle2' });
    await sleep(1400);
    const c = await other.evaluate(() => ({ top4: !!document.querySelector('.leo-top4'), neu: !!document.querySelector('.leo-top4-new'), title: (document.querySelector('#view h3') || {}).textContent || '' }));
    ok(!c.top4 && !c.neu && c.title.includes('茶夢'), '茶夢の画面は変えない');
    await other.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&name=${encodeURIComponent('中村友香')}#kintoun`, { waitUntil: 'networkidle2' });
    await sleep(1400);
    const k = await other.evaluate(() => ({ top4: !!document.querySelector('.leo-top4'), neu: !!document.querySelector('.leo-top4-new'), title: (document.querySelector('#view h3') || {}).textContent || '' }));
    ok(!k.top4 && !k.neu && (k.title.includes('金斗雲') || k.title.includes('金斗雲')), '金斗雲の画面は変えない ' + JSON.stringify(k));
    await other.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&name=${encodeURIComponent('中村友香')}&duty=${encodeURIComponent('児発管')}#top`, { waitUntil: 'networkidle2' });
    await sleep(1400);
    const t = await other.evaluate(() => ({ top4: !!document.querySelector('.leo-top4'), neu: !!document.querySelector('.leo-top4-new'), news: !!document.getElementById('seishinkai_news') || !!document.querySelector('.tf-news'), chair: !!document.querySelector('.tf-chair') }));
    ok(!t.top4 && !t.neu && t.news && t.chair, '総合トップに New 付き4ボタンを出さない ' + JSON.stringify(t));
    await other.close();
  } finally { await br.close(); server.close(); }
  console.log(fails ? fails + ' 件失敗' : 'leo_yuka_top4_new_ui_test ok');
  process.exit(fails ? 1 : 0);
})();
