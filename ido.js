// 移動支援（四日市市 地域生活支援事業）＋ 利用者別 土日スケジュール（支給量）。
// 画面: #nicchu/ido_log（支援記録）, #nicchu/ido_contract（利用契約書類）, #nicchu/ido_seikyu（第6・7・8号様式 請求・実績）, #nicchu/schedule（土日スケジュール）。
const IDO = { month: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 7), form: 'all', link: null, editId: null, schedKind: 'all', schedEdit: null };
const idoBack = '<button class="back noprint" onclick="location.hash=\'nicchu\'">← 日中一時・移動支援へ</button>';
const idoYm = m => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1)); return d.toISOString().slice(0, 10); };
const idoMonthAdd = (m, n) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const idoToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const idoWd = d => '日月火水木金土'.charAt(new Date(d + 'T00:00:00Z').getUTCDay());
const idoReiwa = y => (+y === 2019 ? '元' : +y > 2019 ? String(+y - 2018) : String(y));
const idoMin = t => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? (+m[1] * 60 + +m[2]) : 0; };
const idoDiffMin = (s, e) => Math.max(0, idoMin(e) - idoMin(s));
const idoHours = m => (Math.round((m / 60) * 10) / 10).toFixed(1);
const idoBillHours = m => Math.ceil(Math.max(0, m) / 30) * 0.5;
const idoYen = n => Number(n || 0).toLocaleString('ja-JP');

(function () {
  if (document.getElementById('ido_css')) return;
  const st = document.createElement('style');
  st.id = 'ido_css';
  st.textContent = `.ido-card{background:#fff;border-radius:12px;padding:14px 16px;box-shadow:0 1px 3px #0002;margin:10px 0}
.ido-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.ido-bar input,.ido-bar select{width:auto;margin:0;padding:6px 10px;font-size:15px}
.ido-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px}
.ido-grid label{font-size:13px;color:#555;display:block}
.ido-grid input,.ido-grid select,.ido-grid textarea{font-size:15px;padding:8px;margin:3px 0 0}
.ido-tbl{width:100%;border-collapse:collapse;font-size:14px;background:#fff}
.ido-tbl th,.ido-tbl td{border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top}
.ido-tbl th{background:#f7f4ed;font-weight:700}
.ido-pill{display:inline-block;padding:3px 8px;border-radius:8px;font-size:12.5px;font-weight:700;cursor:pointer;border:1px solid #a8d8c8;background:#e7f4ef;color:#1f7a6b}
.ido-pill.nc{background:#fff3d9;color:#8a5a00;border-color:#ebd08d}
.ido-add{background:#faf8f5;color:#666;border:1px dashed #bbb;padding:3px 8px;border-radius:8px;font-size:12px;width:auto;margin:0}
.ido-sheet{background:#fff;color:#000;padding:10mm;margin:12px 0;border:1px solid #ccc;font-size:11.5px;line-height:1.45;page-break-after:always}
.ido-sheet:last-child{page-break-after:auto}
.ido-sheet h4{margin:0 0 4px;font-size:16px;text-align:center}
.ido-sheet table{width:100%;border-collapse:collapse;font-size:11px;margin:6px 0}
.ido-sheet th,.ido-sheet td{border:1px solid #333;padding:3px 5px;vertical-align:middle}
.ido-sheet th{background:#f2f2f2;text-align:center}
.ido-r{text-align:right}.ido-c{text-align:center}
@media print{header,.noprint,#out{display:none!important}body{background:#fff!important}main,#view{padding:0!important;margin:0!important;max-width:none!important}.ido-sheet{border:0;margin:0;padding:6mm}}`;
  document.head.appendChild(st);
})();

// 1. 支援記録（移動支援）#nicchu/ido_log
async function renderIdoLog() {
  if (DEMO) { $('view').innerHTML = idoBack + '<h3>🚶 支援記録（移動支援）</h3><p>見本モードでは表示しません（ログイン後に開きます）。</p>'; return; }
  $('view').innerHTML = idoBack + '<p>読み込み中…</p>';
  try {
    const m = IDO.month, next = idoYm(m);
    const [users, recs] = await Promise.all([
      sb('ido_user?select=*&order=sort,name'),
      sb(`ido_record?service_date=gte.${m}-01&service_date=lt.${next}&select=*&order=service_date.desc,start_time.desc`)
    ]);
    const active = (users || []).filter(u => u.active);
    const edit = IDO.editId ? (recs || []).find(r => r.id === IDO.editId) : null;
    const uMap = {}; (users || []).forEach(u => uMap[u.id] = u);
    const uOpts = active.map(u => `<option value="${u.id}"${edit && edit.user_id === u.id ? ' selected' : ''}>${esc(u.name)}</option>`).join('');
    const dVal = edit ? edit.service_date : idoToday();
    const sVal = edit ? String(edit.start_time || '').slice(0, 5) : '09:00';
    const eVal = edit ? String(edit.end_time || '').slice(0, 5) : '12:00';
    const tpVal = edit ? edit.support_type : '身体介護なし';

    $('view').innerHTML = idoBack + `<h3 style="color:#1f7a6b">🚶 支援記録（移動支援・四日市市）</h3>
      <p class="note">外出の記録をここに入力します（署名はポータルで受けず、実績記録票を印刷後に確認印をもらいます）。</p>
      <div class="ido-card">
        <h4 style="margin:0 0 8px">${edit ? '記録を直す' : '新しい記録を書く'}</h4>
        <div class="ido-grid">
          <label>利用者 <select id="il_u">${uOpts || '<option value="">先に利用者を追加してください</option>'}</select></label>
          <label>支援日 <input type="date" id="il_d" value="${esc(dVal)}"></label>
          <label>開始時刻 <input type="time" id="il_s" value="${esc(sVal)}"></label>
          <label>終了時刻 <input type="time" id="il_e" value="${esc(eVal)}"></label>
          <label>身体介護 <select id="il_tp"><option${tpVal === '身体介護なし' ? ' selected' : ''}>身体介護なし</option><option${tpVal === '身体介護あり' ? ' selected' : ''}>身体介護あり</option></select></label>
          <label>担当ヘルパー <input type="text" id="il_hp" value="${esc(edit ? edit.helper_name : '')}" placeholder="氏名"></label>
          <label>出発地 <input type="text" id="il_or" value="${esc(edit ? edit.origin || '' : '')}" placeholder="自宅 など"></label>
          <label>目的地 <input type="text" id="il_ds" value="${esc(edit ? edit.destination || '' : '')}" placeholder="買い物・病院 など"></label>
          <label>記入者 <input type="text" id="il_st" value="${esc(edit ? edit.staff_name : (typeof MY_FULL_NAME === 'string' ? MY_FULL_NAME : ''))}" placeholder="記入者名"></label>
          <label>交通費等メモ <input type="text" id="il_ex" value="${esc(edit ? edit.expense_note || '' : '')}" placeholder="任意"></label>
        </div>
        <div class="ido-grid" style="margin-top:6px">
          <label>支援内容 <textarea id="il_ac" rows="2">${esc(edit ? edit.activity || '' : '')}</textarea></label>
          <label>ご様子 <textarea id="il_sn" rows="2">${esc(edit ? edit.state || '' : '')}</textarea></label>
        </div>
        <div class="ido-bar" style="margin-top:8px">
          <button type="button" style="width:auto;padding:8px 18px" onclick="idoSaveRec(${edit ? edit.id : 'null'})">${edit ? '更新する' : '記録を保存'}</button>
          ${edit ? '<button type="button" class="back" onclick="IDO.editId=null;renderIdoLog()">やめる</button>' : ''}
          <span id="il_msg" class="note"></span>
        </div>
      </div>

      <div class="ido-card">
        <div class="ido-bar">
          <b>${esc(m)} の記録（${(recs || []).length}件）</b>
          <input type="month" value="${esc(m)}" onchange="IDO.month=this.value||IDO.month;IDO.editId=null;renderIdoLog()">
          <button type="button" class="back" onclick="IDO.month=idoMonthAdd(IDO.month,-1);renderIdoLog()">前月</button>
          <button type="button" class="back" onclick="IDO.month=idoMonthAdd(IDO.month,1);renderIdoLog()">翌月</button>
        </div>
        <div class="sheet-scroll" style="margin-top:8px">
          <table class="ido-tbl">
            <tr><th>日付</th><th>利用者</th><th>時刻（時間）</th><th>区分</th><th>行き先</th><th>ヘルパー</th><th>内容・ご様子</th><th></th></tr>
            ${(recs || []).map(r => {
              const u = uMap[r.user_id] || {};
              return `<tr>
                <td>${esc(r.service_date.slice(5))}（${idoWd(r.service_date)}）</td>
                <td>${esc(u.name || '')}</td>
                <td>${esc(String(r.start_time || '').slice(0, 5))}〜${esc(String(r.end_time || '').slice(0, 5))}<br><small>${idoHours(r.actual_minutes)}時間</small></td>
                <td>${esc(r.support_type)}</td>
                <td>${esc((r.origin || '') + (r.destination ? ' → ' + r.destination : ''))}</td>
                <td>${esc(r.helper_name)}</td>
                <td>${esc(r.activity || '')}${r.state ? '<br><small style="color:#666">' + esc(r.state) + '</small>' : ''}</td>
                <td style="white-space:nowrap"><button class="back" onclick="IDO.editId=${r.id};renderIdoLog()">直す</button> <button class="back" onclick="idoDelRec(${r.id})">削除</button></td>
              </tr>`;
            }).join('') || '<tr><td colspan="8">この月の記録はありません。</td></tr>'}
          </table>
        </div>
      </div>

      <details class="ido-card">
        <summary style="cursor:pointer;font-weight:700">👤 移動支援の利用者を管理（${(users || []).length}名）</summary>
        <div style="margin-top:10px">
          <div class="ido-grid">
            <label>氏名 <input type="text" id="iu_n" placeholder="利用者氏名"></label>
            <label>ふりがな <input type="text" id="iu_k" placeholder="ふりがな"></label>
            <label>受給者証番号（10桁） <input type="text" id="iu_r" maxlength="10" placeholder="数字のみ"></label>
            <label>身体介護区分 <select id="iu_t"><option>身体介護なし</option><option>身体介護あり</option></select></label>
            <label>月支給量（時間） <input type="number" step="0.5" min="0" id="iu_h" placeholder="例：16"></label>
            <label>負担上限月額（円） <input type="number" min="0" id="iu_c" value="0"></label>
          </div>
          <button type="button" style="width:auto;padding:8px 16px;margin-top:8px" onclick="idoAddUser()">利用者を追加</button>
          <table class="ido-tbl" style="margin-top:10px">
            <tr><th>氏名</th><th>受給者証番号</th><th>区分</th><th>支給量（月）</th><th>状態</th><th></th></tr>
            ${(users || []).map(u => `<tr>
              <td>${esc(u.name)}</td>
              <td>${esc(u.recipient_no || '未設定')}</td>
              <td>${esc(u.support_type)}</td>
              <td><input type="number" step="0.5" min="0" value="${u.supply_hours ?? ''}" style="width:6em;margin:0;padding:4px" onchange="idoPatchUser(${u.id},{supply_hours:this.value===''?null:+this.value})"> 時間</td>
              <td>${u.active ? '利用中' : '休止/終了'}</td>
              <td><button class="back" onclick="idoPatchUser(${u.id},{active:${!u.active}})">${u.active ? '休止にする' : '再開'}</button></td>
            </tr>`).join('')}
          </table>
        </div>
      </details>`;
  } catch (e) { $('view').innerHTML = idoBack + `<p>${esc(e.message)}</p>`; }
}

async function idoSaveRec(id) {
  const user_id = +$('il_u').value, service_date = $('il_d').value, start_time = $('il_s').value, end_time = $('il_e').value;
  const support_type = $('il_tp').value, helper_name = $('il_hp').value.trim(), staff_name = $('il_st').value.trim();
  const origin = $('il_or').value.trim() || null, destination = $('il_ds').value.trim() || null;
  const activity = $('il_ac').value.trim() || null, state = $('il_sn').value.trim() || null, expense_note = $('il_ex').value.trim() || null;
  if (!user_id) return alert('利用者を選んでください');
  if (!service_date || !start_time || !end_time || end_time <= start_time) return alert('日付と時刻（開始＜終了）を正しく入れてください');
  if (!helper_name || !staff_name) return alert('担当ヘルパーと記入者を入れてください');
  try {
    const body = { user_id, service_date, start_time, end_time, support_type, origin, destination, helper_name, staff_name, activity, state, expense_note, updated_at: new Date().toISOString() };
    if (id) await sb(`ido_record?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(body) });
    else await sb('ido_record', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(body) });
    IDO.editId = null;
    IDO.month = service_date.slice(0, 7);
    renderIdoLog();
  } catch (e) { alert(e.message); }
}
async function idoDelRec(id) {
  if (!confirm('この支援記録を削除しますか？')) return;
  try { await sb(`ido_record?id=eq.${id}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); renderIdoLog(); } catch (e) { alert(e.message); }
}
async function idoAddUser() {
  const name = $('iu_n').value.trim(), kana = $('iu_k').value.trim() || null, recipient_no = $('iu_r').value.trim() || null;
  const support_type = $('iu_t').value, h = $('iu_h').value, supply_hours = h === '' ? null : +h, copay_limit = +($('iu_c').value || 0);
  if (!name) return alert('氏名を入れてください');
  if (recipient_no && !/^[0-9]{1,10}$/.test(recipient_no)) return alert('受給者証番号は数字10桁以内で入れてください');
  try {
    await sb('ido_user', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ name, kana, recipient_no, support_type, supply_hours, copay_limit }) });
    renderIdoLog();
  } catch (e) { alert(e.message); }
}
async function idoPatchUser(id, patch) {
  try { await sb(`ido_user?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }) }); renderIdoLog(); } catch (e) { alert(e.message); }
}

// 2. 利用契約書類（移動支援）#nicchu/ido_contract
const IDO_SIGN_URL = t => location.origin + location.pathname.replace(/[^/]*$/, '') + 'ido_contract_sign.html?t=' + t;
const idoLastLog = logs => (logs || []).filter(x => x.method !== 'あとで署名').sort((a, b) => b.signed_at.localeCompare(a.signed_at))[0];
const idoDocSt = logs => {
  const l = idoLastLog(logs);
  if (l) return `<span style="color:#2e6b4f">✅ ${esc(l.method)}${l.agent_name ? '（' + esc(l.agent_name) + '・' + esc(l.agent_relation || '') + '）' : ''} ${esc(l.signed_on || '')}</span>`;
  return (logs || []).length ? '⏳ あとで署名' : '<span style="color:#b00020">未</span>';
};

async function renderIdoContract() {
  if (DEMO) { $('view').innerHTML = idoBack + '<h3>📄 利用契約書類（移動支援）</h3><p>見本モードでは表示しません（ログイン後に開きます）。</p>'; return; }
  $('view').innerHTML = idoBack + '<p>読み込み中…</p>';
  try {
    const [types, us, logs] = await Promise.all([
      sb('ido_doc_type?select=code,label,version,body&order=sort'),
      sb('ido_user?select=id,name,contract_start,active&order=sort,name'),
      sb('ido_doc_log?select=id,user_id,doc_code,version,method,agent_name,agent_relation,reason,signed_on,signed_at,memo&order=signed_at')
    ]);
    IDO.types = types || [];
    const active = (us || []).filter(u => u.active);
    const nm = n => esc(n).replace(/'/g, '');
    const li = IDO.link ? `<div class="ido-card" style="border:2px solid #1f7a6b"><b>${esc(IDO.link.name)} さんの署名リンク</b>（1回限り・1週間）<br><input id="ic_url" readonly value="${esc(IDO.link.url)}" style="width:100%" onclick="this.select()"><p><button style="width:auto;padding:8px 14px" onclick="const i=$('ic_url');i.select();navigator.clipboard&&navigator.clipboard.writeText(i.value);$('ic_m').textContent='コピーしました'">コピー</button> <span id="ic_m"></span> <a href="${esc(IDO.link.url)}" target="_blank" rel="noopener"><button style="width:auto;padding:8px 14px">✍️ タブレットで署名を開く</button></a> <button class="back" onclick="IDO.link=null;renderIdoContract()">閉じる</button></p></div>` : '';

    $('view').innerHTML = idoBack + `<h3 style="color:#1f7a6b">📄 利用契約書類（移動支援・四日市市）</h3>${li}
      <div class="ido-card"><p class="note">四日市市 移動支援事業の利用契約書・重要事項説明書・個人情報使用同意書です。「印刷」でA4出力、「紙で署名済み」で控え記録、「署名リンク発行」でタブレット／スマホ署名ができます。</p>
      ${active.length ? `<div class="sheet-scroll"><table class="ido-tbl">
        <tr><th>利用者</th>${IDO.types.map(t => `<th>${esc(t.label)}</th>`).join('')}<th>契約開始日</th><th></th></tr>
        ${active.map(u => `<tr><td>${esc(u.name)}</td>${IDO.types.map(t => `<td>${idoDocSt((logs || []).filter(l => l.user_id === u.id && l.doc_code === t.code))}<br>
          <button class="back" onclick="idoPaper(${u.id},'${t.code}','${nm(u.name)}','${nm(t.label)}')">紙で署名済み</button>
          <button class="back" onclick="idoPrintDoc(${u.id},'${t.code}')">印刷</button></td>`).join('')}
          <td>${esc(u.contract_start || '')}</td>
          <td><button style="width:auto;padding:8px 12px" onclick="idoIssue(${u.id},'${nm(u.name)}')">署名リンク発行</button></td></tr>`).join('')}
      </table></div>` : '<p>先に「支援記録（移動支援）」の下部から利用者を追加してください。</p>'}</div>
      <div class="ido-card"><h4>文面を見る・編集</h4><p>${IDO.types.map(t => `<button class="back" onclick="idoEditDoc('${t.code}')">${esc(t.label)}</button>`).join(' ')}</p><div id="ic_body"></div></div>`;
  } catch (e) { $('view').innerHTML = idoBack + `<p>${esc(e.message)}</p>`; }
}
function idoEditDoc(code) {
  const t = (IDO.types || []).find(x => x.code === code); if (!t) return;
  $('ic_body').innerHTML = `<p class="note">{氏名} が利用者名に置き換わります。</p><label>版 <input id="ic_ver" value="${esc(t.version)}" style="width:8em"></label><textarea id="ic_txt" rows="18" style="width:100%;box-sizing:border-box">${esc(t.body)}</textarea><p><button style="width:auto;padding:8px 16px" onclick="idoSaveDoc('${code}')">文面を保存</button> <span id="ic_em"></span></p>`;
}
async function idoSaveDoc(code) {
  try {
    await sb(`ido_doc_type?code=eq.${code}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ body: $('ic_txt').value, version: $('ic_ver').value.trim() || 'R8.12', updated_at: new Date().toISOString() }) });
    $('ic_em').textContent = '保存しました';
    const t = (IDO.types || []).find(x => x.code === code); if (t) { t.body = $('ic_txt').value; t.version = $('ic_ver').value.trim(); }
  } catch (e) { $('ic_em').textContent = e.message; }
}
async function idoIssue(uid, name) {
  const types = IDO.types || [];
  const pick = prompt(`署名する書類の番号（複数はカンマ区切り）\n${types.map((t, i) => (i + 1) + ': ' + t.label).join('\n')}`, types.map((_, i) => i + 1).join(',')); if (!pick) return;
  const docs = pick.split(/[,、\s]+/).map(x => types[+x - 1] && types[+x - 1].code).filter(Boolean); if (!docs.length) return alert('番号が正しくありません');
  let me = ''; try { me = typeof myName === 'function' ? await myName() : ''; } catch (_) {}
  const ex = prompt('説明した職員の氏名', me || ''); if (!ex) return;
  try { const t = await sb('rpc/ido_doc_issue', { method: 'POST', body: JSON.stringify({ p_user_id: uid, p_docs: docs, p_explainer: ex }) }); IDO.link = { name, url: IDO_SIGN_URL(t) }; renderIdoContract(); } catch (e) { alert(e.message); }
}
async function idoPaper(uid, code, name, label) {
  const d = prompt(`${name} さんの「${label}」の署名日（YYYY-MM-DD）を入れてください。`); if (!d) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return alert('日付は 2026-12-29 の形で入れてください');
  const memo = prompt('メモ（保管場所など、任意）', '') || '';
  try { await sb('rpc/ido_doc_mark_paper', { method: 'POST', body: JSON.stringify({ p_user_id: uid, p_doc: code, p_signed_on: d, p_memo: memo }) }); renderIdoContract(); } catch (e) { alert(e.message); }
}
async function idoPrintDoc(uid, code) {
  try {
    const [u] = await sb(`ido_user?id=eq.${uid}&select=name`), t = (IDO.types || []).find(x => x.code === code);
    const ls = await sb(`ido_doc_log?user_id=eq.${uid}&doc_code=eq.${code}&select=*&order=signed_at`), l = idoLastLog(ls);
    const body = String(t.body || '').replace(/\{氏名\}/g, u ? u.name : '');
    const sig = l && l.signature ? `<img src="${l.signature}" style="max-height:70px;border:1px solid #ccc;padding:4px">` : '<div style="height:56px;border-bottom:1px solid #333;width:260px"></div>';
    $('view').innerHTML = `<div class="noprint"><button class="back" onclick="renderIdoContract()">← 契約書類へ</button> <button style="width:auto;padding:8px 18px" onclick="window.print()">印刷する（A4）</button></div>
      <div class="ido-sheet">
        <div style="white-space:pre-wrap;font-size:12px;line-height:1.7">${esc(body)}</div>
        <div style="margin-top:24px;border-top:1px solid #333;padding-top:12px">
          <p>署名日：${l && l.signed_on ? esc(l.signed_on) : '令和　　年　　月　　日'}</p>
          <p>利用者氏名：${esc(u ? u.name : '')}　　印</p>
          ${l && l.agent_name ? `<p>代理人：${esc(l.agent_name)}（続柄：${esc(l.agent_relation || '')}）</p>` : ''}
          ${sig}
        </div>
      </div>`;
  } catch (e) { alert(e.message); }
}

// 3. 請求書類・実績記録票（四日市市 第6・7・8号様式）#nicchu/ido_seikyu
async function renderIdoSeikyu() {
  if (DEMO) { $('view').innerHTML = idoBack + '<h3>🖨️ 請求書類・実績記録票</h3><p>見本モードでは表示しません（ログイン後に開きます）。</p>'; return; }
  $('view').innerHTML = idoBack + '<p>読み込み中…</p>';
  try {
    const m = IDO.month, next = idoYm(m), yr = m.slice(0, 4), mo = +m.slice(5, 7);
    const [offRows, users, recs] = await Promise.all([
      sb('ido_office?id=eq.1&select=*'),
      sb('ido_user?select=*&order=sort,name'),
      sb(`ido_record?service_date=gte.${m}-01&service_date=lt.${next}&select=*&order=service_date,start_time`)
    ]);
    const off = (offRows && offRows[0]) || { corp_name: '', office_name: '', address: '', rep_name: '', unit_price_body: 1800, unit_price_no_body: 1000 };
    const byU = {}; (recs || []).forEach(r => { (byU[r.user_id] = byU[r.user_id] || []).push(r); });
    const summaries = (users || []).filter(u => (byU[u.id] || []).length).map(u => {
      const list = byU[u.id];
      let bodyMin = 0, noBodyMin = 0;
      list.forEach(r => { if (r.support_type === '身体介護あり') bodyMin += r.actual_minutes; else noBodyMin += r.actual_minutes; });
      const bodyH = idoBillHours(bodyMin), noBodyH = idoBillHours(noBodyMin);
      const fee = Math.round(bodyH * (off.unit_price_body || 0) + noBodyH * (off.unit_price_no_body || 0));
      const copay = Math.min(fee, Math.floor(fee * 0.1), u.copay_limit || 0);
      const claim = Math.max(0, fee - copay);
      return { u, list, bodyH, noBodyH, totalH: bodyH + noBodyH, fee, copay, claim };
    });
    const totCount = summaries.length, totH = summaries.reduce((s, x) => s + x.totalH, 0), totFee = summaries.reduce((s, x) => s + x.fee, 0), totCopay = summaries.reduce((s, x) => s + x.copay, 0), totClaim = summaries.reduce((s, x) => s + x.claim, 0);

    const form6 = (IDO.form === 'all' || IDO.form === '6') ? `<div class="ido-sheet">
      <p style="margin:0;font-size:10px">第６号様式</p>
      <h4>四日市市移動支援費請求書</h4>
      <p style="text-align:right">令和${idoReiwa(yr)}年　　月　　日</p>
      <p>四日市市長 宛</p>
      <div style="text-align:right;margin:8px 0">
        請求者　所在地：${esc(off.address)}<br>
        法人名：${esc(off.corp_name)}<br>
        事業所名：${esc(off.office_name)}（番号：${esc(off.office_no || '未設定')}）<br>
        代表者：${esc(off.rep_name)}　　印
      </div>
      <p>令和${idoReiwa(yr)}年${mo}月分の移動支援費について、下記のとおり請求します。</p>
      <table>
        <tr><th>請求金額（市請求額）</th><td class="ido-r" style="font-size:15px;font-weight:700">¥${idoYen(totClaim)}</td></tr>
        <tr><th>利用者数（件数）</th><td class="ido-r">${totCount} 名</td></tr>
        <tr><th>総算定時間数</th><td class="ido-r">${totH.toFixed(1)} 時間</td></tr>
        <tr><th>総費用額 / 利用者負担額</th><td class="ido-r">¥${idoYen(totFee)} / ¥${idoYen(totCopay)}</td></tr>
      </table>
      <p style="font-size:10px;margin-top:10px">※ 提出期限：サービス提供月の翌月10日まで。</p>
    </div>` : '';

    const form7 = (IDO.form === 'all' || IDO.form === '7') ? `<div class="ido-sheet">
      <p style="margin:0;font-size:10px">第７号様式</p>
      <h4>四日市市移動支援費請求明細書（令和${idoReiwa(yr)}年${mo}月分）</h4>
      <p style="margin:4px 0">事業所：${esc(off.office_name)}（番号：${esc(off.office_no || '未設定')}）</p>
      <table>
        <tr><th>受給者証番号</th><th>利用者氏名</th><th>身体あり(h)</th><th>身体なし(h)</th><th>総時間(h)</th><th>総費用額</th><th>負担額</th><th>市請求額</th></tr>
        ${summaries.map(x => `<tr>
          <td class="ido-c">${esc(x.u.recipient_no || '')}</td><td>${esc(x.u.name)}</td>
          <td class="ido-r">${x.bodyH.toFixed(1)}</td><td class="ido-r">${x.noBodyH.toFixed(1)}</td><td class="ido-r">${x.totalH.toFixed(1)}</td>
          <td class="ido-r">¥${idoYen(x.fee)}</td><td class="ido-r">¥${idoYen(x.copay)}</td><td class="ido-r">¥${idoYen(x.claim)}</td>
        </tr>`).join('') || '<tr><td colspan="8" class="ido-c">この月の記録がありません</td></tr>'}
        <tr><th colspan="4">合計</th><th class="ido-r">${totH.toFixed(1)}</th><th class="ido-r">¥${idoYen(totFee)}</th><th class="ido-r">¥${idoYen(totCopay)}</th><th class="ido-r">¥${idoYen(totClaim)}</th></tr>
      </table>
    </div>` : '';

    const form8 = (IDO.form === 'all' || IDO.form === '8') ? summaries.map(x => `<div class="ido-sheet">
      <p style="margin:0;font-size:10px">第８号様式</p>
      <h4>移動支援サービス提供実績記録票（令和${idoReiwa(yr)}年${mo}月分）</h4>
      <table>
        <tr><th>受給者証番号</th><td>${esc(x.u.recipient_no || '')}</td><th>利用者氏名</th><td>${esc(x.u.name)}</td><th>月支給量</th><td>${x.u.supply_hours != null ? x.u.supply_hours + '時間' : ''}</td></tr>
        <tr><th>事業所番号</th><td>${esc(off.office_no || '')}</td><th>事業所名</th><td colspan="3">${esc(off.office_name)}</td></tr>
      </table>
      <table>
        <tr><th>日付</th><th>曜日</th><th>開始</th><th>終了</th><th>算定時間</th><th>身体介護</th><th>出発 → 目的</th><th>担当ヘルパー</th><th>利用者確認印</th></tr>
        ${x.list.map(r => `<tr>
          <td class="ido-c">${+r.service_date.slice(8)}</td><td class="ido-c">${idoWd(r.service_date)}</td>
          <td class="ido-c">${esc(String(r.start_time).slice(0, 5))}</td><td class="ido-c">${esc(String(r.end_time).slice(0, 5))}</td>
          <td class="ido-r">${idoBillHours(r.actual_minutes).toFixed(1)}h</td><td class="ido-c">${r.support_type === '身体介護あり' ? 'あり' : 'なし'}</td>
          <td>${esc((r.origin || '') + (r.destination ? ' → ' + r.destination : ''))}</td><td>${esc(r.helper_name)}</td><td></td>
        </tr>`).join('')}
        <tr><th colspan="4">合計（${x.list.length}回）</th><th class="ido-r">${x.totalH.toFixed(1)}h</th><th colspan="4"></th></tr>
      </table>
    </div>`).join('') : '';

    $('view').innerHTML = `<div class="noprint">${idoBack}
      <h3 style="color:#1f7a6b">🖨️ 請求書類・実績記録票（四日市市 第6・7・8号様式）</h3>
      <div class="ido-card ido-bar">
        <label>月 <input type="month" value="${esc(m)}" onchange="IDO.month=this.value||IDO.month;renderIdoSeikyu()"></label>
        <label>様式 <select onchange="IDO.form=this.value;renderIdoSeikyu()">
          <option value="all"${IDO.form === 'all' ? ' selected' : ''}>すべて（第6・7・8号）</option>
          <option value="6"${IDO.form === '6' ? ' selected' : ''}>第6号（請求書）</option>
          <option value="7"${IDO.form === '7' ? ' selected' : ''}>第7号（明細書）</option>
          <option value="8"${IDO.form === '8' ? ' selected' : ''}>第8号（実績記録票）</option>
        </select></label>
        <button type="button" style="width:auto;padding:8px 18px" onclick="window.print()">印刷する（A4）</button>
      </div>
      <details class="ido-card">
        <summary style="cursor:pointer;font-weight:700">事業所・単価設定（一度入れれば保存されます）</summary>
        <div class="ido-grid" style="margin-top:8px">
          <label>事業所番号（10桁） <input id="io_no" value="${esc(off.office_no || '')}" maxlength="10"></label>
          <label>事業所名 <input id="io_nm" value="${esc(off.office_name || '')}"></label>
          <label>法人名 <input id="io_cp" value="${esc(off.corp_name || '')}"></label>
          <label>所在地 <input id="io_ad" value="${esc(off.address || '')}"></label>
          <label>代表者 <input id="io_rp" value="${esc(off.rep_name || '')}"></label>
          <label>身体あり単価（1時間あたり円） <input type="number" id="io_pb" value="${off.unit_price_body ?? 1800}"></label>
          <label>身体なし単価（1時間あたり円） <input type="number" id="io_pn" value="${off.unit_price_no_body ?? 1000}"></label>
        </div>
        <button type="button" style="width:auto;padding:8px 16px;margin-top:8px" onclick="idoSaveOffice()">設定を保存</button>
      </details>
    </div>${form6}${form7}${form8 || (IDO.form === '8' ? '<p class="noprint">この月の実績はありません。</p>' : '')}`;
  } catch (e) { $('view').innerHTML = idoBack + `<p>${esc(e.message)}</p>`; }
}
async function idoSaveOffice() {
  try {
    await sb('ido_office?id=eq.1', { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({
      office_no: $('io_no').value.trim() || null, office_name: $('io_nm').value.trim(), corp_name: $('io_cp').value.trim(),
      address: $('io_ad').value.trim(), rep_name: $('io_rp').value.trim(),
      unit_price_body: +($('io_pb').value || 0), unit_price_no_body: +($('io_pn').value || 0), updated_at: new Date().toISOString()
    }) });
    renderIdoSeikyu();
  } catch (e) { alert(e.message); }
}

// 4. 利用者別 土日スケジュール（支給量）#nicchu/schedule
function idoWeekendDates(m) {
  const out = [], y = +m.slice(0, 4), mo = +m.slice(5, 7), last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  for (let d = 1; d <= last; d++) {
    const dt = new Date(Date.UTC(y, mo - 1, d)), wd = dt.getUTCDay();
    if (wd === 0 || wd === 6) out.push(dt.toISOString().slice(0, 10));
  }
  return out;
}
async function renderNicchuSchedule() {
  if (DEMO) { $('view').innerHTML = idoBack + '<h3>📅 利用者別 土日スケジュール（支給量）</h3><p>見本モードでは表示しません（ログイン後に開きます）。</p>'; return; }
  $('view').innerHTML = idoBack + '<p>読み込み中…</p>';
  try {
    const m = IDO.month, next = idoYm(m), wds = idoWeekendDates(m);
    const [idoUsers, ncUsers, plans, idoRecs] = await Promise.all([
      sb('ido_user?select=id,name,supply_hours,active&order=sort,name'),
      sb('nicchu_user?select=id,name,supply_hours,active&order=sort,name'),
      sb(`ido_weekend_plan?plan_date=gte.${m}-01&plan_date=lt.${next}&select=*`),
      sb(`ido_record?service_date=gte.${m}-01&service_date=lt.${next}&select=user_id,service_date,actual_minutes`)
    ]);
    const rows = [];
    if (IDO.schedKind !== 'nc') (idoUsers || []).filter(u => u.active).forEach(u => rows.push({ kind: '移動支援', u }));
    if (IDO.schedKind !== 'ido') (ncUsers || []).filter(u => u.active).forEach(u => rows.push({ kind: '日中一時', u }));

    const ed = IDO.schedEdit;
    const editor = ed ? `<div class="ido-card" style="border:2px solid #1f7a6b">
      <b>${esc(ed.name)} さん（${esc(ed.kind)}） ${esc(ed.date.slice(5))}（${idoWd(ed.date)}）</b>
      <div class="ido-bar" style="margin-top:8px">
        <label>開始 <input type="time" id="is_s" value="${esc(ed.start || '09:00')}"></label>
        <label>終了 <input type="time" id="is_e" value="${esc(ed.end || '12:00')}"></label>
        <label>メモ <input type="text" id="is_m" value="${esc(ed.memo || '')}" placeholder="行き先・備考"></label>
        <button type="button" style="width:auto;padding:8px 16px" onclick="idoSavePlan()">保存</button>
        ${ed.planId ? `<button type="button" class="back" onclick="idoDelPlan(${ed.planId})">予定を消す</button>` : ''}
        <button type="button" class="back" onclick="IDO.schedEdit=null;renderNicchuSchedule()">閉じる</button>
      </div>
    </div>` : '';

    $('view').innerHTML = idoBack + `<h3 style="color:#1f7a6b">📅 利用者別 土日スケジュール（支給量）</h3>
      <p class="note">受給者証の支給量（月の時間）に合わせて、土日の予定を一覧で管理できます。土日のセルを押すと予定を登録・変更できます。</p>
      ${editor}
      <div class="ido-card">
        <div class="ido-bar">
          <label>月 <input type="month" value="${esc(m)}" onchange="IDO.month=this.value||IDO.month;IDO.schedEdit=null;renderNicchuSchedule()"></label>
          <label>種別 <select onchange="IDO.schedKind=this.value;renderNicchuSchedule()">
            <option value="all"${IDO.schedKind === 'all' ? ' selected' : ''}>すべて（移動支援・日中一時）</option>
            <option value="ido"${IDO.schedKind === 'ido' ? ' selected' : ''}>移動支援のみ</option>
            <option value="nc"${IDO.schedKind === 'nc' ? ' selected' : ''}>日中一時のみ</option>
          </select></label>
          <button type="button" class="back" onclick="IDO.month=idoMonthAdd(IDO.month,-1);renderNicchuSchedule()">前月</button>
          <button type="button" class="back" onclick="IDO.month=idoMonthAdd(IDO.month,1);renderNicchuSchedule()">翌月</button>
          <span style="margin-left:auto;font-size:13px"><a href="gl:g23">旧Googleシート（参考）</a></span>
        </div>
        <div class="sheet-scroll" style="margin-top:8px">
          <table class="ido-tbl">
            <tr><th>利用者</th><th>支給量（月）</th><th>予定合計</th><th>残り</th>${wds.map(d => `<th style="text-align:center;color:${idoWd(d) === '日' ? '#b00020' : '#1a5fb4'}">${+d.slice(5, 7)}/${+d.slice(8)}<br>(${idoWd(d)})</th>`).join('')}</tr>
            ${rows.map(({ kind, u }) => {
              const myPlans = (plans || []).filter(p => p.service_kind === kind && p.user_id === u.id);
              const planMin = myPlans.reduce((s, p) => s + idoDiffMin(p.start_time, p.end_time), 0);
              const supH = u.supply_hours != null ? +u.supply_hours : null;
              const usedH = +(planMin / 60).toFixed(1);
              const remH = supH != null ? +(supH - usedH).toFixed(1) : null;
              const tblName = kind === '移動支援' ? 'ido_user' : 'nicchu_user';
              return `<tr>
                <td style="white-space:nowrap"><b>${esc(u.name)}</b><br><small style="color:#666">${esc(kind)}</small></td>
                <td style="white-space:nowrap"><input type="number" step="0.5" min="0" value="${supH ?? ''}" style="width:5.5em;margin:0;padding:3px" onchange="idoSetSupply('${tblName}',${u.id},this.value)"> 時間</td>
                <td style="white-space:nowrap">${usedH.toFixed(1)} 時間</td>
                <td style="white-space:nowrap;font-weight:700;color:${remH != null && remH < 0 ? '#b00020' : '#1f7a6b'}">${remH == null ? '未設定' : (remH < 0 ? '超過 ' + Math.abs(remH) + 'h' : remH.toFixed(1) + ' 時間')}</td>
                ${wds.map(d => {
                  const p = myPlans.find(x => x.plan_date === d);
                  const nm = esc(u.name).replace(/'/g, '');
                  if (p) return `<td style="text-align:center"><button type="button" class="ido-pill${kind === '日中一時' ? ' nc' : ''}" onclick="IDO.schedEdit={kind:'${kind}',userId:${u.id},name:'${nm}',date:'${d}',planId:${p.id},start:'${String(p.start_time).slice(0, 5)}',end:'${String(p.end_time).slice(0, 5)}',memo:'${esc(p.memo || '').replace(/'/g, '')}'};renderNicchuSchedule()">${kind === '移動支援' ? '移' : '日'} ${esc(String(p.start_time).slice(0, 5))}-${esc(String(p.end_time).slice(0, 5))}</button></td>`;
                  return `<td style="text-align:center"><button type="button" class="ido-add" onclick="IDO.schedEdit={kind:'${kind}',userId:${u.id},name:'${nm}',date:'${d}',planId:null,start:'${kind === '移動支援' ? '09:00' : '07:00'}',end:'${kind === '移動支援' ? '12:00' : '13:00'}',memo:''};renderNicchuSchedule()">＋</button></td>`;
                }).join('')}
              </tr>`;
            }).join('') || `<tr><td colspan="${4 + wds.length}">利用者が登録されていません。</td></tr>`}
          </table>
        </div>
      </div>`;
  } catch (e) { $('view').innerHTML = idoBack + `<p>${esc(e.message)}</p>`; }
}
async function idoSetSupply(tbl, id, v) {
  try { await sb(`${tbl}?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ supply_hours: v === '' ? null : +v, updated_at: new Date().toISOString() }) }); renderNicchuSchedule(); } catch (e) { alert(e.message); }
}
async function idoSavePlan() {
  const ed = IDO.schedEdit; if (!ed) return;
  const start_time = $('is_s').value, end_time = $('is_e').value, memo = $('is_m').value.trim() || null;
  if (!start_time || !end_time || end_time <= start_time) return alert('開始・終了時刻を正しく入れてください');
  try {
    await sb('ido_weekend_plan?on_conflict=service_kind,user_id,plan_date', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ service_kind: ed.kind, user_id: ed.userId, plan_date: ed.date, start_time, end_time, memo, updated_at: new Date().toISOString() }) });
    IDO.schedEdit = null; renderNicchuSchedule();
  } catch (e) { alert(e.message); }
}
async function idoDelPlan(id) {
  if (!confirm('この予定を消しますか？')) return;
  try { await sb(`ido_weekend_plan?id=eq.${id}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); IDO.schedEdit = null; renderNicchuSchedule(); } catch (e) { alert(e.message); }
}
