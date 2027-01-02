// 中村友香のレオホーム上部4ボタン。520/640/900で同じ大きさ・横スクロールなし。ほかの職員・茶夢は変えない。
// node tools/leo_yuka_top4_ui_test.js
const puppeteer = require('puppeteer-core');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 8098;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(ROOT, u === '/' ? 'index.html' : u.replace(/^\//, ''));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('no'); return; }
  const ext = path.extname(file);
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png' };
  res.writeHead(200, { 'content-type': types[ext] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});
(async () => {
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  try {
    for (const w of [520, 640, 900]) {
      const p = await (await br.createBrowserContext()).newPage();
      p.on('pageerror', e => { console.log('PAGEERROR', e.message); fails++; });
      await p.setViewport({ width: w, height: 980 });
      await p.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&name=${encodeURIComponent('中村友香')}&duty=${encodeURIComponent('児発管')}#leo`, { waitUntil: 'networkidle2' });
      await sleep(1600);
      const top = await p.evaluate((vw) => {
        const btns = [...document.querySelectorAll('.leo-top4 .leo-top4-btn')];
        const boxes = btns.map(b => { const r = b.getBoundingClientRect(); return { t: b.getAttribute('data-top4') || '', w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left), y: Math.round(r.top) }; });
        const names = btns.map(b => b.getAttribute('data-top4') || '');
        const icons = btns.map(b => ((b.querySelector('.leo-top4-ico') || {}).textContent || '').trim());
        const same = boxes.length === 4 && boxes.every(b => Math.abs(b.w - boxes[0].w) <= 1 && Math.abs(b.h - boxes[0].h) <= 1);
        const left = document.querySelector('.leo-head-left');
        const tools = document.querySelector('.leo-head-tools');
        const title = document.querySelector('.leo-head-left h3');
        const titleText = title ? title.textContent.trim() : '';
        const cal = document.getElementById('leo_home_cal');
        const lr = left && left.getBoundingClientRect();
        const tr = tools && tools.getBoundingClientRect();
        const titleR = title && title.getBoundingClientRect();
        const calR = cal && cal.getBoundingClientRect();
        const beside = !!(lr && tr && titleR && tr.left >= lr.right - 2 && Math.abs(tr.top - lr.top) < 24);
        const aboveCal = !!(tr && calR && tr.bottom <= calR.top + 2);
        const oneRow = boxes.every((b, i) => i === 0 || (b.x > boxes[i - 1].x && Math.abs(b.y - boxes[0].y) <= 2));
        const punchBits = {
          clock: ((document.getElementById('pl_clock') || {}).textContent || '').trim(),
          go: ((document.querySelector('.leo-top4-go') || {}).textContent || '').trim(),
          goBox: (() => { const el = document.querySelector('.leo-top4-go'); if (!el) return null; const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), fs: getComputedStyle(el).fontSize }; })(),
        };
        return {
          hash: location.hash,
          titleText,
          names,
          icons,
          same,
          beside,
          aboveCal,
          oneRow,
          punchBits,
          punchGo: !!document.querySelector('.leo-top4-go'),
          over: document.documentElement.scrollWidth > innerWidth + 1,
          n: btns.length,
          boxes,
        };
      }, w);
      ok(top.hash === '#leo' && top.n === 4, w + ' ゆか先生のレオホームに4ボタン ' + JSON.stringify(top.names));
      ok(top.titleText === 'レオ', w + ' 見出しはレオだけ ' + JSON.stringify(top.titleText));
      ok(top.names.join('|') === '星心会ニュース|会長からひとこと|出退勤|私への依頼', w + ' 左からの並び');
      ok(top.icons.join('|') === '📰|👑|⏰|📣', w + ' 元のアイコン ' + JSON.stringify(top.icons));
      ok(top.same, w + ' 4つ同じ大きさ ' + JSON.stringify(top.boxes));
      ok(top.beside && top.aboveCal, w + ' 見出しの右、カレンダーの上');
      ok(top.oneRow, w + ' 右枠の中で横一列 ' + JSON.stringify(top.boxes));
      ok(top.punchGo && top.punchBits.clock && top.punchBits.go === '出勤・退勤する', w + ' 時刻と出勤・退勤するを残す ' + JSON.stringify(top.punchBits));
      ok(!top.over, w + ' 横スクロールなし');

      await p.click('.leo-top4 a[href="#sknews"]');
      await sleep(1400);
      const news = await p.evaluate(() => ({ hash: location.hash, h: (document.querySelector('#view h3') || {}).textContent || '', news: !!document.getElementById('seishinkai_news'), title: ((document.querySelector('#seishinkai_news .sk-title') || {}).textContent || '') }));
      ok(news.hash === '#sknews' && news.h.includes('星心会ニュース') && news.news, w + ' 星心会ニュースへ ' + JSON.stringify(news));
      const newsBack = await p.evaluate(() => [...document.querySelectorAll('#view button.back')].map(b => b.textContent.trim()));
      ok(newsBack.filter(t => t.includes('もどる')).length <= 1 && newsBack.some(t => t.includes('レオへ')), w + ' ニュース画面の戻るはレオへ（もどるの二重なし） ' + JSON.stringify(newsBack));

      await p.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&name=${encodeURIComponent('中村友香')}&duty=${encodeURIComponent('児発管')}#leo`, { waitUntil: 'networkidle2' });
      await sleep(1200);
      await p.click('.leo-top4 a[href="#hitokoto"]');
      await sleep(1400);
      const chair = await p.evaluate(() => ({ hash: location.hash, h: (document.querySelector('#view h3') || {}).textContent || '', box: !!document.getElementById('chair_message'), text: ((document.getElementById('chair_message') || {}).innerText || '').slice(0, 80) }));
      ok(chair.hash === '#hitokoto' && chair.h.includes('会長からひとこと') && chair.box, w + ' 会長からひとことへ ' + JSON.stringify(chair));

      await p.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&name=${encodeURIComponent('中村友香')}&duty=${encodeURIComponent('児発管')}#leo`, { waitUntil: 'networkidle2' });
      await sleep(1200);
      await p.click('.leo-top4 a[href="#dakoku"]');
      await sleep(1200);
      const dk = await p.evaluate(() => ({ hash: location.hash, text: document.body.innerText }));
      ok(dk.hash === '#dakoku' && dk.text.includes('出退勤打刻'), w + ' 出退勤は既存の打刻画面');

      await p.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&name=${encodeURIComponent('中村友香')}&duty=${encodeURIComponent('児発管')}#leo`, { waitUntil: 'networkidle2' });
      await sleep(1200);
      await p.click('#leo_todo_btn');
      await sleep(400);
      const todo = await p.evaluate(() => {
        const panel = document.getElementById('home_todo'), btn = document.getElementById('leo_todo_btn');
        return { open: panel && !panel.hidden, exp: btn && btn.getAttribute('aria-expanded'), text: (panel && panel.innerText) || '' };
      });
      ok(todo.open && todo.exp === 'true', w + ' 私への依頼で一覧パネルが開く');
      await p.close();
    }

    const other = await (await br.createBrowserContext()).newPage();
    await other.setViewport({ width: 640, height: 900 });
    await other.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&name=${encodeURIComponent('中村文')}#leo`, { waitUntil: 'networkidle2' });
    await sleep(1400);
    const o = await other.evaluate(() => ({ top4: !!document.querySelector('.leo-top4'), punch: !!document.querySelector('.pl-punch'), folders: !!document.querySelector('.leo-folder'), title: ((document.querySelector('#view h3') || {}).textContent || '') }));
    ok(!o.top4 && !o.punch && o.folders, 'ほかのレオ職員のホームは4ボタンなし');
    ok(o.title.includes('レオ（児発・放デイ）'), 'ほかのレオ職員の見出しは（児発・放デイ）を残す');
    await other.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&name=${encodeURIComponent('中村友香')}#chamu`, { waitUntil: 'networkidle2' });
    await sleep(1400);
    const c = await other.evaluate(() => ({ top4: !!document.querySelector('.leo-top4'), punch: !!document.querySelector('.pl-punch'), title: (document.querySelector('#view h3') || {}).textContent || '' }));
    ok(!c.top4 && !c.punch && c.title.includes('茶夢'), '茶夢の画面は変えない');
    await other.close();
  } finally { await br.close(); server.close(); }
  console.log(fails ? fails + ' 件失敗' : 'leo_yuka_top4_ui_test ok');
  process.exit(fails ? 1 : 0);
})();
