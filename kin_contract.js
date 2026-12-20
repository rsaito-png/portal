// 金斗雲 書類（利用契約書・重要事項説明書・計画書）(#kintoun/contract)。本文はDriveの既存PDFを転用したページ画像（kin_doc_body）。署名は本人スマホ（contract_sign.html）。
// サービス終了の判定（本体は kin_ledger.js。単独で読み込まれたとき用）
if (typeof kinEnded !== 'function') { var kinEnded = u => !!(u && u.contract_end); var kinShowInMonth = (u, m, hasRec) => !kinEnded(u) || !!hasRec || String(u.contract_end).slice(0, 7) >= m; }
// 書類の種類は kin_doc_type に行を足すと増える。署名は追記専用ログ kin_doc_log。計画書の同意は #kintoun/consent（kin_consent）。
const KC2 = { link: null, body: null, docs: {} };
const KC2_URL = t => location.origin + location.pathname.replace(/[^/]*$/, '') + 'contract_sign.html?t=' + t;
const kc2Memo = m => { const t = String(m || '').trim(); if (!t) return ''; const u = /https:\/\/\S+/.exec(t); const rest = t.replace(/https:\/\/\S+/, '').replace(/紙で署名済み[。.\s]*/, '').trim(); return (u ? ` <a href="${esc(u[0])}" target="_blank" rel="noopener">原本を見る / Ver original</a>` : '') + (rest ? ` <small>${esc(rest)}</small>` : ''); };
// 署名の証拠（画像）がなければ ✅ を出さない。紙は「📄 紙」＋メモのリンク。
const kc2St = (logs) => { const l = (logs || []).filter(x => x.method !== 'あとで署名').sort((a, b) => b.signed_at.localeCompare(a.signed_at))[0]; if (l) { const dt = esc(l.signed_on || new Date(l.signed_at).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' }));
  if (l.method === '紙で署名済み') return `<span style="color:#555">📄 紙(原本${l.memo ? 'あり' : 'の記録なし'}) / Papel ${dt}</span>${kc2Memo(l.memo)}`;
  if (l.method === '署名困難') return `<span style="color:#8a4b00">⚠ 署名困難（署名なし） / Sem assinatura ${dt}${l.reason ? '（理由：' + esc(l.reason) + '）' : ''}</span>`;
  if (!l.has_sig) return `<span style="color:#b00020">❗ 署名画像なし / Sem imagem ${dt}</span>`;
  return `<span style="color:#2e6b4f">✅ ${esc(l.method)}${l.agent_name ? '（' + esc(l.agent_name) + '・' + esc(l.agent_relation || '') + '）' : ''} ${dt}</span>`; }
  return (logs || []).length ? '⏳ あとで署名 / Assinar depois' : '<span style="color:#b00020">未署名 / Não assinado</span>'; };
async function renderKinContract() {
  const back = `<button class="back" onclick="location.hash='kintoun'">← 金斗雲へ</button>`;
  if (DEMO) { $('view').innerHTML = back + '<p>見本モードでは表示しません（ログイン後に開きます）。</p>'; return; }
  $('view').innerHTML = '<p>読み込み中…</p>';
  try {
    let [types, us, logs, cons, plans] = await Promise.all([sb('kin_doc_type?select=*&order=sort'), sb('kin_user?select=id,name,address_class,contract_start,contract_end&order=name'), sb('kin_doc_log_state?select=id,user_id,doc_code,method,agent_name,agent_relation,reason,signed_on,signed_at,memo,has_sig&order=signed_at'), sb('kin_consent_state?select=user_name,version,via,memo,has_sig'), sb('kin_plan?select=user_name,version'), (typeof dvList === 'function' ? dvList('金斗雲') : null)]);
    const cur = {}; plans.forEach(p => { if (!cur[p.user_name] || cur[p.user_name] < p.version) cur[p.user_name] = p.version; });
    const planSt = n => { if (!(n in cur)) return '計画なし / Sem plano'; const c = cons.find(x => x.user_name === n && x.version === cur[n]); if (!c) return '<span style="color:#b00020">未同意 / Sem consentimento</span>'; if (c.via === '紙') return `<span style="color:#555">📄 紙(原本${c.memo ? 'あり' : 'の記録なし'}) / Papel</span>${kc2Memo(c.memo)}`; return c.has_sig ? '<span style="color:#2e6b4f">✅ 同意済み / Consentido</span>' : '<span style="color:#b00020">❗ 署名画像なし / Sem imagem</span>'; };
    const sp = types.filter(t => t.sign_in_portal), ended = us.filter(u => kinEnded(u)); us = us.filter(u => !kinEnded(u)); const no = us.filter(u => !u.address_class);
    const nm = n => esc(n).replace(/'/g, '');
    const li = KC2.link ? `<div class="card" style="border:2px solid #2e6b4f"><b>${esc(KC2.link.name)} さんの署名リンク / Link de assinatura</b>（1回限り・1週間 / uso único, 1 semana）<br><input id="kc2_url" readonly value="${esc(KC2.link.url)}" style="width:100%" onclick="this.select()"><p><button onclick="const i=$('kc2_url');i.select();navigator.clipboard&&navigator.clipboard.writeText(i.value);$('kc2_m').textContent='コピーしました / Copiado'">コピー / Copiar</button> <span id="kc2_m"></span> <a href="${esc(KC2.link.url)}" target="_blank" rel="noopener"><button>この端末で署名画面を開く（タブレット） / Abrir nesta tela</button></a> <button class="back" onclick="KC2.link=null;renderKinContract()">閉じる / Fechar</button></p><p class="note">このURLをご本人に送ってください。新しく発行すると古い未使用リンクは使えなくなります。</p></div>` : '';
    $('view').innerHTML = back + `<h3>📄 利用契約書・重要事項説明書 <small style="font-weight:400;color:#666">/ Contrato e explicação de pontos importantes</small></h3>${li}
    ${no.length ? `<div class="card" style="border-left:6px solid #c60">⚠ 住所区分が未設定: ${esc(no.map(u => u.name).join('、'))}（設定するまで署名リンクを出せません。本文の事業所住所が59-4／715-5で変わります）</div>` : ''}
    <div class="card"><p class="note">本文はDriveの既存PDF（R8.10）をそのまま転用しています。署名は、説明職員を指定して署名リンクを発行し、本人のスマホで行います（本人／代理の方／署名困難／あとで）。紙で署名済みの書類は、職員が確認して「紙で署名済み」を記録します（自動では署名済みにしません）。契約書に署名があると、契約開始日が空の場合だけ署名日が入ります。</p>
    <table class="tbl"><tr><th>利用者 / Usuário</th><th>住所区分 / Endereço</th><th>居宅介護計画書 / Plano</th>${sp.map(t => `<th>${esc(t.label)}</th>`).join('')}<th>契約開始日 / Início</th><th></th></tr>
    ${us.map(u => `<tr><td>${esc(u.name)}</td><td><select onchange="kc2Cls(${u.id},this.value)"><option value="">未設定</option><option ${u.address_class === '59-4' ? 'selected' : ''}>59-4</option><option ${u.address_class === '715-5' ? 'selected' : ''}>715-5</option><option ${u.address_class === '自宅' ? 'selected' : ''}>自宅</option></select></td><td>${planSt(u.name)} <a href="#kintoun/consent">同意画面 / Consentimento</a></td>
      ${sp.map(t => `<td>${kc2St(logs.filter(l => l.user_id === u.id && l.doc_code === t.code))}<br><button class="back" onclick="kc2Paper(${u.id},'${t.code}','${nm(u.name)}','${nm(t.label)}')">紙で署名済み / Assinado em papel</button></td>`).join('')}<td>${esc(u.contract_start || '')}</td>
      <td>${u.address_class ? `<button onclick="kc2Issue(${u.id},'${nm(u.name)}')">署名リンク発行 / Gerar link</button>` : '<span style="color:#c60">住所区分を設定</span>'}${typeof dvCell === 'function' ? dvCell('金斗雲', u.id, u.name) : ''}</td></tr>`).join('')}</table></div>
    ${ended.length ? `<details class="card"><summary>終了した利用者（${ended.length}名） / Encerrados</summary><ul>${ended.map(u => `<li>${esc(u.name)}（${esc(u.contract_end)} 終了）${typeof dvCell === 'function' ? dvCell('金斗雲', u.id, u.name) : ''}</li>`).join('')}</ul></details>` : ''}
    <div class="card"><h4>本文を見る / Ver texto</h4><p>${types.map(t => `<button class="back" onclick="kc2Body('${t.code}','${t.sign_in_portal ? '' : 'plan'}')">${esc(t.label)}</button>`).join(' ')} 住所区分 <select id="kc2_v"><option>59-4</option><option>715-5</option>${us.filter(u => u.address_class === '自宅').map(u => `<option value="u${u.id}">自宅（${esc(u.name)}）</option>`).join('')}</select></p><div id="kc2_body">${KC2.body || ''}</div></div>`;
  } catch (e) { $('view').innerHTML = back + `<p>${esc(e.message)}</p>`; }
}
async function kc2Cls(id, v) { try { await sb(`kin_user?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ address_class: v || null, updated_at: new Date().toISOString() }) }); renderKinContract(); } catch (e) { alert(e.message); } }
async function kc2Body(code, plan) {
  if (plan) { $('kc2_body').innerHTML = '<p>居宅介護計画書の本文と同意は <a href="#kintoun/consent">計画の同意画面</a> で扱います。</p>'; return; }
  const v = $('kc2_v').value, ps = await sb(`kin_doc_body?doc_code=eq.${code}&variant=eq.${v}&select=page_no,image,source_url&order=page_no`);
  KC2.body = ps.length ? ps.map(p => `<img src="${p.image}" style="width:100%;max-width:700px;display:block;border:1px solid #ccc;margin:6px 0" alt="${p.page_no}ページ">`).join('') : '<p>本文が未登録です。</p>'; $('kc2_body').innerHTML = KC2.body;
}
async function kc2Issue(uid, name) {
  const types = (await sb('kin_doc_type?select=code,label&sign_in_portal=eq.true&order=sort'));
  const pick = prompt(`署名する書類の番号を入れてください（複数はカンマ区切り）\nDigite o número do documento (vários: separe com vírgula)\n${types.map((t, i) => (i + 1) + ': ' + t.label).join('\n')}`, types.map((_, i) => i + 1).join(',')); if (!pick) return;
  const docs = pick.split(/[,、\s]+/).map(x => types[+x - 1] && types[+x - 1].code).filter(Boolean); if (!docs.length) return alert('番号が正しくありません / Número inválido');
  let me = ''; try { me = typeof myName === 'function' ? await myName() : ''; } catch (_) {}
  const ex = prompt('説明した職員の氏名\nNome do funcionário que explicou', me || ''); if (!ex) return;
  try { const t = await sb('rpc/kin_doc_issue', { method: 'POST', body: JSON.stringify({ p_user_id: uid, p_docs: docs, p_explainer: ex }) }); KC2.link = { name, url: KC2_URL(t) }; renderKinContract(); } catch (e) { alert(e.message); }
}
async function kc2Paper(uid, code, name, label) {
  const d = prompt(`${name} さんの「${label}」は、紙で署名済みであることを確認しましたか？\n確認済みなら署名日（YYYY-MM-DD）を入れてください。\nO documento foi assinado em papel e conferido? Digite a data (AAAA-MM-DD).`); if (!d) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return alert('日付は 2026-10-02 の形で入れてください / Use o formato 2026-10-02');
  const memo = prompt('メモ（原本のDriveリンク・保管場所など。リンクは画面に出ます）\nObservação (link do original no Drive / local de guarda)', '') || '';
  try { await sb('rpc/kin_doc_mark_paper', { method: 'POST', body: JSON.stringify({ p_user_id: uid, p_doc: code, p_signed_on: d, p_memo: memo }) }); renderKinContract(); } catch (e) { alert(e.message); }
}
