// 金斗雲（居宅介護）計画同意。Googleフォームの代わり。データは Supabase（kin_plan / kin_consent）
// サービス終了の判定（本体は kin_ledger.js。単独で読み込まれたとき用）
if (typeof kinEnded !== 'function') { var kinEnded = u => !!(u && u.contract_end); var kinShowInMonth = (u, m, hasRec) => !kinEnded(u) || !!hasRec || String(u.contract_end).slice(0, 7) >= m; }
const KIN_DEMO = { plans: [{ user_name: '利用者A', version: 1, term: '1期', period: '2026年11月〜2027年4月', body: '（見本）【長期目標】自宅で安心して暮らす。\n【援助内容】週2回、調理と掃除の支援を行う。' }], cons: [] };
let KIN = { name: null };
async function kinData() {
  if (DEMO) return KIN_DEMO;
  const [plans, cons] = await Promise.all([sb('kin_plan?order=user_name,version'), sb('kin_consent_state?select=id,user_name,version,consented_at,writer,proxy_name,proxy_relation,explained_by_name,via,memo,has_sig&order=consented_at.desc')]);
  return { plans, cons };
}
function kinCurrent(plans) { const m = {}; plans.forEach(p => { if (!m[p.user_name] || m[p.user_name].version < p.version) m[p.user_name] = p; }); return m; }
async function renderKin() {
  $('view').innerHTML = '<p>読み込み中…</p>';
  const back = `<button class="back" onclick="location.hash='kintoun'">← 金斗雲へ / Voltar</button>`;
  try {
    const [{ plans, cons }, kus] = await Promise.all([kinData(), DEMO ? [] : sb('kin_user?select=id,name,contract_end').catch(() => []), (!DEMO && typeof dvList === 'function') ? dvList('金斗雲') : null]), cur = kinCurrent(plans); let names = Object.keys(cur);
    KIN.uid = Object.fromEntries((kus || []).map(u => [u.name, u.id]));
    const kinEndNames = new Set((kus || []).filter(u => u.contract_end).map(u => u.name)); names = names.filter(n => !kinEndNames.has(n) || n === KIN.name);
    const dvc = n => KIN.uid && KIN.uid[n] && typeof dvCell === 'function' ? dvCell('金斗雲', KIN.uid[n], n) : '';
    if (KIN.name && cur[KIN.name]) return $('view').innerHTML = back + kinForm(cur[KIN.name], cons) + (dvc(KIN.name) ? `<div class="card"><p>書類の控え（ご本人がいつでも見られるページ・見るだけ・期限なし）</p><p class="note">同意済みの居宅介護計画（過去の版も）と、署名済みの契約書・重要事項説明書を見られます。リンクは利用者ごとに1つです。</p>${dvc(KIN.name)}</div>` : '');
    const done = n => cons.find(c => c.user_name === n && c.version === cur[n].version);
    const memoLink = m => typeof kc2Memo === 'function' ? kc2Memo(m) : '';
    const stat = c => !c ? '<span style="color:#b00020">⬜ 未同意 / Sem consentimento</span>' : c.via === '紙' ? `<span style="color:#555">📄 紙(原本${c.memo ? 'あり' : 'の記録なし'}) / Papel</span>` : c.has_sig ? '<span style="color:#2e6b4f">✅ 同意済み / Consentido</span>' : '<span style="color:#b00020">❗ 署名画像なし / Sem imagem</span>';
    const rows = names.map(n => { const c = done(n);
      return `<tr><td>${esc(n)}</td><td>${stat(c)}</td><td>${c ? esc(new Date(c.consented_at).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' })) + (c.via === '紙' ? memoLink(c.memo) : '／' + esc(c.writer) + (c.proxy_name ? '（' + esc(c.proxy_name) + '・' + esc(c.proxy_relation) + '）' : '') + '／説明：' + esc(c.explained_by_name || '')) : ''}</td>
      <td><button onclick="KIN.name='${esc(n).replace(/'/g, '')}';renderKin()">${c ? '見る / Ver' : '同意をとる / Coletar'}</button>${dvc(n)}</td></tr>`; }).join('');
    $('view').innerHTML = back + `<h3>居宅介護計画の同意 <small style="font-weight:400;color:#666">/ Consentimento do plano</small></h3>${demoNote()}<p class="note">利用者を選び、計画を見せて、iPadで同意をいただきます。</p>
      ${names.length ? `<table class="tbl"><tr><th>利用者 / Usuário</th><th>状態 / Situação</th><th>記録 / Registro</th><th></th></tr>${rows}</table><p>同意済み / Consentidos ${names.filter(done).length} ／ ${names.length}</p>` : '<p>計画がまだ登録されていません（準備中です）。</p>'}`;
  } catch (e) { $('view').innerHTML = back + `<p>${esc(e.message)}</p>`; }
}
function kinForm(p, cons) {
  const c = cons.find(x => x.user_name === p.user_name && x.version === p.version);
  return `<h3>${esc(p.user_name)} さんの居宅介護計画</h3><p class="note">${esc(p.term || '')} ${esc(p.period || '')}（版 ${p.version}）</p>
    <div class="card" style="white-space:pre-wrap;font-size:18px;line-height:1.7">${esc(p.body || '（本文なし）')}</div>
    ${c ? `<p>${c.via === '紙' ? '📄 紙で同意済み(原本は下のリンク) / Consentimento em papel' : c.has_sig ? '✅ 同意済み / Consentido' : '❗ 署名画像なし / Sem imagem'} ${esc(new Date(c.consented_at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }))}${c.via === '紙' ? (typeof kc2Memo === 'function' ? kc2Memo(c.memo) : '') : '（' + esc(c.writer) + (c.proxy_name ? '：' + esc(c.proxy_name) + '・' + esc(c.proxy_relation) : '') + '／説明：' + esc(c.explained_by_name || '') + '）'}</p><button onclick="KIN.name=null;renderKin()">一覧へ / Voltar</button>`
    : `<div class="card"><p>ここからは、ご本人またはご家族にタブレットをお渡しください。<br><small>Entregue o tablet ao usuário ou à família.</small></p>
      <label style="font-size:18px"><input type="checkbox" id="kc_ok" style="width:auto;transform:scale(1.5);margin-right:10px"> 説明を受け、理解し、同意します / Recebi a explicação, entendi e concordo</label>
      <p>記入者 / Quem preenche：<label><input type="radio" name="kc_w" value="本人" checked onchange="kinW()" style="width:auto"> 本人</label> <label><input type="radio" name="kc_w" value="代理人" onchange="kinW()" style="width:auto"> 代理人</label></p>
      <div id="kc_px" hidden><p>代理人氏名 <input id="kc_pn" maxlength="100"></p><p>続柄 <input id="kc_pr" maxlength="50" placeholder="例：母"></p></div>
      <p>手書きサイン（必須） / Assinatura à mão (obrigatória)</p><canvas id="kc_cv" width="600" height="200" style="border:1px solid #888;background:#fff;width:100%;max-width:600px;touch-action:none"></canvas>
      <p><button class="back" onclick="kinClear()">書き直す / Refazer</button></p>
      <button onclick="kinSave('${esc(p.user_name).replace(/'/g, '')}',${p.version})" style="font-size:18px;padding:12px 28px">同意する / Concordar</button> <button class="back" onclick="KIN.name=null;renderKin()">やめる / Cancelar</button> <div id="kc_m"></div></div>
      <div class="card"><p>ご本人のスマホで署名してもらう場合（1週間・1回限り） / Assinar no celular do usuário (1 semana, uso único)</p><button class="back" onclick="kinIssue('${esc(p.user_name).replace(/'/g, '')}')">署名リンク発行 / Gerar link</button><div id="kc_link"></div></div>`}` + kinInit();
}
function kinInit() { setTimeout(() => { const cv = $('kc_cv'); if (!cv) return; const g = cv.getContext('2d'); g.lineWidth = 3; g.lineCap = 'round'; let dn = false;
  const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
  cv.onpointerdown = e => { dn = true; cv.dirty = true; const [x, y] = pt(e); g.beginPath(); g.moveTo(x, y); cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => { if (!dn) return; const [x, y] = pt(e); g.lineTo(x, y); g.stroke(); };
  cv.onpointerup = () => { dn = false; }; }, 0); return ''; }
function kinW() { $('kc_px').hidden = document.querySelector('input[name=kc_w]:checked').value !== '代理人'; }
function kinClear() { const cv = $('kc_cv'); cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); cv.dirty = false; }
async function kinSave(user_name, version) {
  const m = $('kc_m'), w = document.querySelector('input[name=kc_w]:checked').value, pn = $('kc_pn').value.trim(), pr = $('kc_pr').value.trim();
  if (!$('kc_ok').checked) { m.textContent = '同意のチェックを入れてください。 / Marque a caixa de consentimento.'; return; }
  if (w === '代理人' && (!pn || !pr)) { m.textContent = '代理人の氏名と続柄を入れてください。 / Informe o nome e o parentesco do representante.'; return; }
  if (DEMO) { m.textContent = '見本モードなので保存しません。'; return; }
  if (!$('kc_cv').dirty) { m.textContent = '署名を書いてください。 / Escreva a assinatura.'; return; }
  try { const cv = $('kc_cv'), signature = cv.toDataURL('image/png'), explained_by_name = await myName();
    await sb('kin_consent', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ user_name, version, writer: w, proxy_name: w === '代理人' ? pn : null, proxy_relation: w === '代理人' ? pr : null, explained_by_name, signature }) });
    KIN.name = null; $('view').innerHTML = `<p style="font-size:20px">✅ 同意を記録しました。ありがとうございました。タブレットを職員にお返しください。</p><button onclick="renderKin()">一覧へ</button>`;
  } catch (e) { m.textContent = e.message + '（すでに同意済みか、権限がありません）'; }
}

const KIN_URL = t => location.origin + location.pathname.replace(/[^/]*$/, '') + 'consent_sign.html?t=' + t;
async function kinIssue(user_name) {
  try { const us = await sb(`kin_user?select=id&name=eq.${encodeURIComponent(user_name)}`); if (!us.length) return alert('利用者台帳に見つかりません / Usuário não encontrado');
    const ex = prompt('説明した職員の氏名\nNome do funcionário que explicou', '宮本'); if (!ex) return;
    const t = await sb('rpc/kin_consent_issue', { method: 'POST', body: JSON.stringify({ p_user_id: us[0].id, p_explainer: ex }) }), u = KIN_URL(t);
    $('kc_link').innerHTML = `<p style="word-break:break-all"><a href="${esc(u)}" target="_blank">${esc(u)}</a></p><button class="back" onclick="navigator.clipboard.writeText('${esc(u)}')">コピー / Copiar</button> <a href="${esc(u)}" target="_blank">この端末で署名画面を開く / Abrir nesta tela</a>`;
  } catch (e) { alert(e.message); }
}
