// 送迎用職員の顔写真を、非公開バケットへ入れる（SQL適用後。このPRでは実行しない）。
// 写真は公開リポジトリに置かない。PHOTO_DIR に次のファイルを置く：
//   saito.png（齊藤　連。新しい丸写真）
//   nakamura_yuka.png
//   nakamura_aya.png
//   shimomura.png
// 使い方:
//   PHOTO_DIR=/path/to/photos SUPABASE_URL=... SUPABASE_ANON_KEY=... ACCESS_TOKEN=... node tools/leo_sougei_staff_photo_seed.js
// ACCESS_TOKEN は、この表を直せるログイン職員のアクセストークン。service_role は使わない。
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIR = process.env.PHOTO_DIR;
const URL = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_ANON_KEY;
const TOKEN = process.env.ACCESS_TOKEN;
const BUCKET = 'leo-sougei-staff';
const MAP = [
  ['齊藤連', 'saito.png', 'image/png'],
  ['中村友香', 'nakamura_yuka.png', 'image/png'],
  ['中村文', 'nakamura_aya.png', 'image/png'],
  ['下村恵子', 'shimomura.png', 'image/png'],
];
const key = s => String(s || '').replace(/[\s\u3000]/g, '');

if (!DIR || !URL || !KEY || !TOKEN) {
  console.error('PHOTO_DIR, SUPABASE_URL, SUPABASE_ANON_KEY, ACCESS_TOKEN が必要です。');
  process.exit(1);
}

async function api(p, opt = {}) {
  const r = await fetch(URL.replace(/\/$/, '') + p, {
    ...opt,
    headers: { apikey: KEY, Authorization: 'Bearer ' + TOKEN, ...(opt.headers || {}) },
  });
  const tx = await r.text();
  if (!r.ok) throw new Error(p + ' ' + r.status + ' ' + tx);
  try { return tx ? JSON.parse(tx) : null; } catch (e) { return tx; }
}

(async () => {
  const rows = await api('/rest/v1/leo_sougei_staff?select=id,name,photo_path');
  for (const [who, file, mime] of MAP) {
    const row = (rows || []).find(r => key(r.name) === who);
    if (!row) { console.error('行がありません: ' + who); process.exitCode = 1; continue; }
    const fp = path.join(DIR, file);
    if (!fs.existsSync(fp)) { console.error('写真がありません: ' + fp); process.exitCode = 1; continue; }
    const ext = mime === 'image/jpeg' ? 'jpg' : 'png';
    const dest = 'img/' + crypto.randomBytes(16).toString('hex') + '.' + ext;
    const body = fs.readFileSync(fp);
    const up = await fetch(URL.replace(/\/$/, '') + '/storage/v1/object/' + BUCKET + '/' + dest, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + TOKEN, 'Content-Type': mime, 'x-upsert': 'false' },
      body,
    });
    if (!up.ok) throw new Error('upload ' + who + ' ' + up.status + ' ' + await up.text());
    await api('/rest/v1/leo_sougei_staff?id=eq.' + row.id, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ photo_path: dest, updated_at: new Date().toISOString() }),
    });
    console.log('ok', who, dest);
  }
})().catch(e => { console.error(e); process.exit(1); });
