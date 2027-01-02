// 送迎のメモの画像の画面テスト（架空データのみ・ローカルサーバーのみ）。Supabase への通信は差し替える。
// 使い方: リポジトリ直下で python3 -m http.server 8099 を動かしたまま
//   OUT=/tmp/tn/ node tools/leo_transport_note_image_ui_test.js
const puppeteer = require('puppeteer-core'), fs = require('fs'), path = require('path');
const OUT = process.env.OUT || '/tmp/tn/', BASE = process.env.BASE || 'http://localhost:8099/', SB = 'https://zvrardoyxocmqhvyddnf.supabase.co';
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log(...a); let fails = 0; const ok = (c, m) => { log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PNG = Buffer.from(process.env.PNG_B64 || 'iVBORw0KGgoAAAANSUhEUgAAAUAAAADcCAIAAACOIe9xAAACxUlEQVR42u3TQQ0AAAgDsSnBv0uwwIMPSU/CsqYlvS0mkACWBLAkgCWAJQEsCWBJAEsASwJYEsASwJIAlgSwJIAlgCUBLAlgSQBLAEsCWBLAEsCSAJYEsCSAJYAlASwJYEkAn1Za5y0AAwywAAYYYIAFMMAAAwywAAYYYIAFMMAAAyyAAQYYYAEMMMAAC2CAAQYYYAEMMMAAC2CAAQZYAAMMMMACGGCAARbAAAMMsAAGGGCABTDAAAMsgAEGGGCABTDAAAMsgAEGGGABDDDAAAtggAEGWAADDDDAAhhggAEWwAADDLAABhhggAEWwAADDLAABhhggAUwwAADLIABBhhgAQwwwAADLIABBhhgEwAMMMACGGCAAQZYAAMMMMACGGCAARbAAAMMsAAGGGCABTDAAAMMsAAGGGCABTDAAAMsgAEGGGABDDDAAAtggAEGWAADDDDAAhhggAEWwAADDDDAAhhggAEWwAADDLAABhhggAUwwAADLIABBhhgAQwwwAALYIABBlgAAwwwwAALYIABBlgAAwwwwAIYYIABFsAAAwywAAYYYIABFsAAAwywAAYYYIAFMMAAAyyAAQYYYAEMMMAAC2CAAQZYAAMMMMACGGCAAQZYAAMMMMACGGCAARbAAAMMsAAGGGCABTDAAAMsgAEGGGABLAEsCWBJAEsASwJYEsCSAJYAlgSwJIAlASwBLAlgSQBLAEsCWBLAkgCWAJYEsCSAJYAlASwJYEkASwBLAlgSwJIAlgCWBLAkgCWAJQEsCWBJAEsASwJYEsCSAJYAlgSwJIAlgCUBLAlgSQBLAEsCWBLAkgCWAJYEsCSAJYAlASwJYEkASwBLAlgSwBLAkgCWBLAkgCWAJQEsCWBJAEsASwJYEsASwJIAlgSwJIAlgCUBLAlgSQBLAEsCWBLAkgCWAJYEsCSAJYAlASwJYEkASwBLAlgSwBLAkgCWBLAkgCWAJQEsCWBJAEsASwJYEsASwJIAlgSwJIAlgCUBLAlgSQBLAEsCWBLAkgCWAJYEsCSAJYAlASwJYEkASwBLAlgSwBLAkgCWBLAkgCWAJQEsCWBLAEsCSAJYEsCSAJYAlASzppAFkNPHj9c8ltQAAAABJRU5ErkJggg==', 'base64');
const NOTE = '（見本）チャイルドシートのロックを確認する。';
const CHILD = 'テスト 太郎';
const IMG_PATH = 'img/' + 'ab'.repeat(16) + '.png';

(async () => {
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const st = { info: { name: CHILD, transport_mode: '送迎あり', transport_note: NOTE, transport_note_image: IMG_PATH, soudan_office: null }, patches: [], uploads: [], publicHits: 0, authGets: 0, noCol: false };
  async function mkPage(w, h, role) {
    const p = await br.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    p.on('pageerror', e => { log('PAGEERROR', e.message); fails++; });
    await p.setRequestInterception(true);
    p.on('request', req => {
      const u = req.url(); if (!u.startsWith(SB)) return req.continue();
      const raw = u.slice(SB.length), pathOnly = decodeURIComponent(raw.split('?')[0]);
      const json = (b, s = 200) => req.respond({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
      if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
      if (pathOnly.startsWith('/storage/v1/object/public/')) { st.publicHits++; return json({ message: 'public url blocked' }, 403); }
      if (pathOnly.startsWith('/storage/v1/object/authenticated/leo-transport-notes/')) {
        st.authGets++;
        return req.respond({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: PNG });
      }
      if (pathOnly.startsWith('/storage/v1/object/leo-transport-notes/') && req.method() === 'POST') {
        st.uploads.push(pathOnly); return req.respond({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '{}' });
      }
      if (pathOnly.startsWith('/storage/')) return json({});
      if (pathOnly.startsWith('/rest/v1/staff_profiles')) return json([{ duty: role === '事務' ? '事務' : '現場支援員', nikki_name: '山田 職員' }]);
      if (pathOnly.startsWith('/rest/v1/leo_children')) return json([{ name: CHILD, kind: '放デイ' }]);
      if (pathOnly.startsWith('/rest/v1/leo_child_info')) {
        if (req.method() === 'PATCH') { const b = JSON.parse(req.postData() || '{}'); st.patches.push(b); Object.assign(st.info, b); return req.respond({ status: 204, headers: { 'access-control-allow-origin': '*' }, body: '' }); }
        if (req.method() === 'POST') { const b = JSON.parse(req.postData() || '[]')[0] || {}; st.patches.push(b); Object.assign(st.info, b); return req.respond({ status: 201, headers: { 'access-control-allow-origin': '*' }, body: '' }); }
        const row = st.noCol ? { name: CHILD, transport_mode: '送迎あり', transport_note: NOTE } : { ...st.info };
        return json([row]);
      }
      if (pathOnly.startsWith('/rest/v1/')) return json([]);
      return json({});
    });
    await p.evaluateOnNewDocument(r => localStorage.setItem('sess', JSON.stringify({ token: 'fake', refresh: 'fake', email: 'test@example.com', role: r, exp: Date.now() + 3600e3 })), role);
    return p;
  }
  const openKid = async p => {
    await p.goto(BASE + 'index.html#leo/userinfo', { waitUntil: 'networkidle0' });
    await sleep(400);
    await p.evaluate(n => uiOpen(n), CHILD);
    await sleep(800);
  };
  const noHScroll = p => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

  let p = await mkPage(640, 1100, '事務');
  await openKid(p);
  const note1 = await p.$eval('[data-f="transport_note"]', el => el.value);
  ok(note1 === NOTE, 'メモ本文が出る');
  ok(!!(await p.$('#ui_tn_box')), '送迎のメモの下に画像欄がある');
  ok(!!(await p.$('img.ui-tn-img')), '画像が表示される');
  ok(st.authGets > 0, '画像はログイン付きで読む');
  ok(st.publicHits === 0, '公開URLは使わない');
  const src = await p.$eval('img.ui-tn-img', el => el.getAttribute('src') || '');
  ok(src.startsWith('blob:') || src.startsWith('data:'), '画面の画像は公開URLではない');
  ok(await noHScroll(p), '幅640pxで横スクロールなし');
  await p.evaluate(() => document.querySelector('#ui_tn_box').scrollIntoView({ block: 'center' }));
  await p.screenshot({ path: OUT + 'tn_640.png' });

  await p.setViewport({ width: 390, height: 900, deviceScaleFactor: 1 });
  await sleep(200);
  ok(await noHScroll(p), '幅390pxで横スクロールなし');
  await p.evaluate(() => document.querySelector('#ui_tn_box').scrollIntoView({ block: 'center' }));
  await p.screenshot({ path: OUT + 'tn_390.png' });

  const savePatchesBefore = st.patches.length;
  await p.evaluate(() => uiSave());
  await sleep(700);
  const savePatch = st.patches.slice(savePatchesBefore).find(x => x && Object.prototype.hasOwnProperty.call(x, 'transport_note'));
  ok(!savePatch || savePatch.transport_note === NOTE, '保存してもメモ本文は同じ');
  ok(!savePatch || !Object.prototype.hasOwnProperty.call(savePatch, 'transport_note_image'), 'メモ保存は画像パスを消さない');
  await p.close();

  p = await mkPage(640, 1000, '職員');
  await openKid(p);
  ok(!!(await p.$('img.ui-tn-img')), '現場職員も画像を見られる');
  ok(!(await p.$('#ui_tn_file')) && !(await p.evaluate(() => [...document.querySelectorAll('button')].some(b => b.textContent === '画像を選ぶ'))), '現場職員には画像を置く欄を出さない');
  await p.close();

  st.noCol = true; st.info.transport_note_image = undefined;
  p = await mkPage(640, 1000, '事務');
  await openKid(p);
  const body = await p.$eval('#view', el => el.textContent);
  ok(body.includes('leo_transport_note_image.sql'), 'SQL未実行なら案内を出す');
  ok((await p.$eval('[data-f="transport_note"]', el => el.value)) === NOTE, 'SQL未実行でもメモ本文は出る');
  await p.close();

  await br.close();
  if (fails) { console.error(fails + ' failed'); process.exit(1); }
  console.log('leo_transport_note_image_ui_test ok');
})().catch(e => { console.error(e); process.exit(1); });
