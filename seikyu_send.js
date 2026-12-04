// 請求CSVを会長の「私への依頼」へ渡す（#leo/seikyu・#chamu/billing）。国保連へは送らない。
(function (G) {
  const tok = () => { try { return JSON.parse(localStorage.getItem('sess') || '{}').token || ''; } catch (e) { return ''; } };
  const hdr = () => ({ apikey: C.supabaseKey, Authorization: 'Bearer ' + tok() });
  async function uploadOne(path, blob) {
    const r = await fetch(C.supabaseUrl + '/storage/v1/object/seikyu-csv/' + path.split('/').map(encodeURIComponent).join('/'), {
      method: 'POST', headers: { ...hdr(), 'Content-Type': 'text/csv', 'x-upsert': 'true' }, body: blob
    });
    if (!r.ok) throw new Error('ファイルを置けませんでした（' + r.status + '）');
  }
  async function seikyuSendToChair(office, month, files) {
    if (!files || !files.length) throw new Error('先にCSVを作ってください。');
    const stamp = String(Date.now()), packed = [];
    for (const f of files) {
      const path = office + '/' + month + '/' + stamp + '/' + f.name;
      await uploadOne(path, f.blob);
      packed.push({ name: f.name, path: path });
    }
    const r = await sb('rpc/seikyu_send_to_chair', { method: 'POST', body: JSON.stringify({ p_office: office, p_month: month, p_files: packed }) });
    if (!r || r.ok !== true) throw new Error((r && r.message) || '送れませんでした');
    return r;
  }
  function seikyuSendBtnHtml(office, month) {
    return `<p><button type="button" id="seikyu_send_btn" onclick="seikyuSendClick('${office}','${month}')">会長へ送る</button> <span id="seikyu_send_msg" class="note">作ったCSVを、会長の「私への依頼」に渡します。国保連へは送りません。</span></p>`;
  }
  G.seikyuSendToChair = seikyuSendToChair;
  G.seikyuSendBtnHtml = seikyuSendBtnHtml;
  G.SEIKYU_READY = G.SEIKYU_READY || {};
  G.seikyuSendClick = async function (office, month) {
    const msg = document.getElementById('seikyu_send_msg');
    const btn = document.getElementById('seikyu_send_btn');
    const pack = G.SEIKYU_READY[office + ':' + month] || null;
    if (!pack || !pack.length) { if (msg) msg.textContent = '先にCSVを作って、ファイルができてから送ってください。'; return; }
    if (btn) btn.disabled = true;
    if (msg) msg.textContent = '会長へ送っています…';
    try {
      const r = await seikyuSendToChair(office, month, pack);
      if (msg) msg.textContent = '会長の「私への依頼」に送りました。期限は ' + String(r.due || '').replace(/-/g, '/') + ' です。';
    } catch (e) {
      if (msg) msg.textContent = '送れませんでした：' + (e.message || e);
      if (btn) btn.disabled = false;
    }
  };
  async function renderSeikyuRecv() {
    const back = '<button class="back" onclick="location.hash=\'report\'">← 私への依頼へ</button>';
    const parts = (location.hash.slice(1).split('?')[0] || '').split('/');
    const office = parts[2], month = parts[3];
    const ja = office === 'leo' ? 'レオ' : office === 'chamu' ? '茶夢' : '';
    const el = document.getElementById('view');
    if (!ja || !/^\d{4}-\d{2}$/.test(month || '')) { el.innerHTML = back + '<p>リンクが正しくありません。</p>'; return; }
    if (typeof DEMO !== 'undefined' && DEMO) { el.innerHTML = back + '<p>見本モードでは開けません。</p>'; return; }
    el.innerHTML = back + '<p>読み込み中…</p>';
    try {
      const rows = await sb('seikyu_pack?office=eq.' + office + '&month=eq.' + month + '&select=files,sent_at');
      const pack = rows && rows[0];
      if (!pack) { el.innerHTML = back + '<h3>' + ja + '　' + Number(month.slice(5)) + '月分の請求CSV</h3><p>まだファイルが届いていません。</p>'; return; }
      const links = [];
      for (const f of pack.files || []) {
        const r = await fetch(C.supabaseUrl + '/storage/v1/object/sign/seikyu-csv/' + String(f.path).split('/').map(encodeURIComponent).join('/'), {
          method: 'POST', headers: { ...hdr(), 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 600 })
        });
        const j = await r.json();
        if (!r.ok || !j.signedURL) throw new Error('ファイルを開けませんでした');
        links.push({ name: f.name, url: C.supabaseUrl + '/storage/v1' + j.signedURL });
      }
      const when = pack.sent_at ? new Date(pack.sent_at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }) : '';
      el.innerHTML = back + '<h3>' + ja + '　' + Number(month.slice(5)) + '月分の請求CSV</h3>'
        + '<p class="note">届いた日時：' + when + '（東京時間）。国保連へは、中身を確かめてから会長が送ります。ここから国保連へは送れません。</p>'
        + '<p>' + links.map(a => '<a class="card" style="display:inline-block" href="' + a.url + '" download="' + a.name + '">⬇ ' + a.name + '</a>').join(' ') + '</p>';
    } catch (e) {
      el.innerHTML = back + '<p>' + String(e.message || e).replace(/[&<>]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]; }) + '</p>';
    }
  }
  G.renderSeikyuRecv = renderSeikyuRecv;
})(typeof window !== 'undefined' ? window : globalThis);
