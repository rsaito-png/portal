// 送迎用職員の顔写真の画面。見本モード。写真は local-sougei-staff（コミットしない）。
// node tools/leo_sougei_staff_ui_test.js
const puppeteer = require('puppeteer-core');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 8103;
const OUT = process.env.OUT || '/tmp/ssp/';
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(ROOT, u === '/' ? 'index.html' : u.replace(/^\//, ''));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('no'); return; }
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});
(async () => {
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const photoDir = path.join(ROOT, 'local-sougei-staff');
  const hasPhotos = fs.existsSync(path.join(photoDir, 'saito.png'));
  try {
    const open = async (w, h, hash, name, duty) => {
      const p = await (await br.createBrowserContext()).newPage();
      p.on('pageerror', e => { console.log('PAGEERROR', e.message); fails++; });
      await p.setViewport({ width: w, height: h });
      const q = `demo=1&name=${encodeURIComponent(name || '中村友香')}&duty=${encodeURIComponent(duty || '児発管')}`;
      await p.goto(`http://127.0.0.1:${PORT}/index.html?${q}${hash}`, { waitUntil: 'networkidle2' });
      await sleep(900);
      return p;
    };
    const noHScroll = p => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

    let p = await open(640, 1200, '#leo');
    const home = await p.evaluate(() => {
      const whoAt = document.body.innerText.indexOf('中村友香担当');
      const btn = [...document.querySelectorAll('a.tile')].find(a => (a.getAttribute('href') || '') === '#leo/sougei_staff');
      return {
        who: whoAt >= 0,
        btn: !!btn,
        label: btn ? btn.innerText.replace(/\s+/g, '') : '',
        hrefs: [...document.querySelectorAll('h3.nx')].some(h => h.textContent === '中村友香担当'),
      };
    });
    ok(home.who && home.btn, 'ゆか先生のホームの中村友香担当にボタン');
    ok(home.label.includes('送迎用') && home.label.includes('顔写真'), 'ボタン名は送迎用職員の顔写真');
    ok(await noHScroll(p), 'ホーム幅640pxで横スクロールなし');
    await p.evaluate(() => { const h = [...document.querySelectorAll('h3.nx')].find(x => x.textContent === '中村友香担当'); if (h) h.scrollIntoView({ block: 'start' }); });
    await sleep(200);
    await p.screenshot({ path: OUT + 'home_640.png' });
    await p.close();

    p = await open(390, 1100, '#leo');
    ok(await p.evaluate(() => !!document.querySelector('a[href="#leo/sougei_staff"]')), '狭い幅でもボタンが出る');
    ok(await noHScroll(p), 'ホーム幅390pxで横スクロールなし');
    await p.evaluate(() => { const h = [...document.querySelectorAll('h3.nx')].find(x => x.textContent === '中村友香担当'); if (h) h.scrollIntoView({ block: 'start' }); });
    await sleep(200);
    await p.screenshot({ path: OUT + 'home_390.png' });
    await p.close();

    p = await open(640, 1400, '#leo', '中村文', '現場支援員');
    ok(!(await p.evaluate(() => document.body.innerText.includes('中村友香担当') || !!document.querySelector('a[href="#leo/sougei_staff"]'))), 'ほかのレオ職員ホームにボタンを出さない');
    await p.close();

    p = await open(640, 1400, '#leo', '齊藤連', '児発管');
    ok(!(await p.evaluate(() => !!document.querySelector('a[href="#leo/sougei_staff"]'))), 'ほかの児発管ホームにボタンを出さない');
    await p.close();

    p = await open(640, 1100, '#chamu');
    ok(!(await p.evaluate(() => document.body.innerText.includes('送迎用職員の顔写真'))), '茶夢は変えない');
    await p.close();

    p = await open(640, 1100, '#kintoun');
    ok(!(await p.evaluate(() => document.body.innerText.includes('送迎用職員の顔写真'))), '金斗雲は変えない');
    await p.close();

    p = await open(640, 1400, '#leo/sougei_staff');
    await sleep(600);
    const sheet = await p.evaluate(() => {
      const root = document.querySelector('.ssp-sheet');
      const names = [...document.querySelectorAll('.ssp-name')].map(n => n.innerText.replace(/\s+/g, ''));
      const imgs = [...document.querySelectorAll('#ssp_sheet img.ssp-photo')].map(img => ({ src: img.getAttribute('src') || '', w: img.naturalWidth, h: img.naturalHeight, alt: img.alt }));
      const cols = document.querySelectorAll('#ssp_sheet tbody tr:first-child td').length;
      const emptyRows = document.querySelectorAll('#ssp_sheet .ssp-empty').length;
      const bodyRows = document.querySelectorAll('#ssp_sheet tbody tr').length;
      const printBtn = [...document.querySelectorAll('button')].some(b => /印刷/.test(b.textContent));
      const addBtn = [...document.querySelectorAll('button')].some(b => /新しい職員を足す/.test(b.textContent));
      return {
        title: root ? root.querySelector('h3').textContent : '',
        sub: root ? (root.querySelector('.ssp-sub') || {}).textContent : '',
        names, imgs, printBtn, addBtn, cols, emptyRows, bodyRows,
        publicHit: imgs.some(i => /\/storage\/v1\/object\/public\//.test(i.src) || /^https?:/.test(i.src)),
      };
    });
    ok(sheet.title === 'レオ職員', '見出しはレオ職員');
    ok(sheet.sub === '山下　透和くんの送迎（毎週金曜日）', '山下くんの金曜送迎');
    ok(sheet.names.join('|') === '齊藤連|中村友香|中村文|下村恵子', '4人の並び');
    ok(sheet.cols === 2, '写真列と名前列の2列');
    ok(sheet.emptyRows === 0 && sheet.bodyRows === 4, '下の空行は置かない');
    ok(sheet.printBtn && sheet.addBtn, '印刷と新規追加がある');
    ok(!sheet.publicHit, '写真は公開URLではない');
    if (hasPhotos) {
      ok(sheet.imgs.length === 4 && sheet.imgs.every(i => i.w > 0), '4人の写真が出る');
      ok(sheet.imgs[0].w === 260 && sheet.imgs[0].h === 260, '齊藤連は新しい丸写真（260px）');
      ok(sheet.imgs[3].w === 312 && sheet.imgs[3].h === 312, '下村さんは丸い写真');
      ok(sheet.imgs.every(i => i.w === i.h), '4人とも丸く切った写真');
    }
    ok(await noHScroll(p), '表の幅640pxで横スクロールなし');
    await p.screenshot({ path: OUT + 'sheet_640.png', fullPage: true });
    await p.close();

    p = await open(390, 1400, '#leo/sougei_staff');
    await sleep(600);
    ok(await noHScroll(p), '表の幅390pxで横スクロールなし');
    await p.screenshot({ path: OUT + 'sheet_390.png', fullPage: true });
    const ren = await p.evaluate(() => {
      const img = document.querySelector('#ssp_sheet img.ssp-photo');
      return img ? { w: img.naturalWidth, h: img.naturalHeight, src: img.getAttribute('src') || '' } : null;
    });
    if (hasPhotos) ok(ren && ren.w === 260, '狭い幅でもれん先生は新しい写真');
    await p.screenshot({ path: OUT + 'sheet_390_ren.png' });
    await p.close();

    p = await open(640, 1400, '#leo/sougei_staff');
    await p.evaluate(() => sspAddStart());
    await sleep(300);
    ok(await p.evaluate(() => !!document.getElementById('ssp_new_name') && !!document.getElementById('ssp_new_file')), '新しい職員の名前と写真欄');
    await p.screenshot({ path: OUT + 'sheet_add_640.png' });
    await p.close();

    p = await open(640, 1400, '#leo/sougei_staff');
    await p.evaluate(() => sspEditStart());
    await sleep(400);
    const edit = await p.evaluate(() => {
      const inp = document.getElementById('ssp_sub_in');
      return { has: !!inp, val: inp ? inp.value : '', note: document.body.innerText.includes('すぐ下の行も') };
    });
    ok(edit.has && edit.val === '山下　透和くんの送迎（毎週金曜日）', 'レオ職員の下の行を直せる');
    ok(edit.note, '下の行を直す案内が出る');
    await p.evaluate(() => { const el = document.getElementById('ssp_sub_in'); if (el) el.scrollIntoView({ block: 'center' }); });
    await p.screenshot({ path: OUT + 'sheet_edit_sub_640.png', fullPage: true });
    await p.setViewport({ width: 390, height: 1400 });
    await sleep(200);
    ok(await noHScroll(p), '直す画面の幅390pxで横スクロールなし');
    await p.screenshot({ path: OUT + 'sheet_edit_sub_390.png', fullPage: true });
    await p.close();
  } finally {
    await br.close();
    server.close();
  }
  if (fails) { console.log('FAILS', fails); process.exit(1); }
  console.log('leo_sougei_staff_ui_test ok');
})().catch(e => { console.error(e); process.exit(1); });
