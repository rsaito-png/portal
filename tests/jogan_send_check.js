// node tests/jogan_send_check.js — 上限管理の送信（leo_jogan_send.js / supabase/leo_jogan_send.sql）の確認
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const S = require(path.join(root, 'leo_jogan_send.js'));
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
ok(S.maskName('西山 琴') === '西〇琴〇', '伏字 1文字名');
ok(S.maskName('谷口 惺太朗') === '谷〇惺〇朗', '伏字 3文字名');
ok(S.maskName('平山 悠翔') === '平〇悠〇', '伏字');
ok(S.fileName('kekka', '西山 琴', '2026-11') === '西〇様_R8.11上限管理結果票.pdf', 'ファイル名A');
ok(S.fileName('ichiran', '市川 碧音', '2026-11') === '市〇様_R8.11利用者負担額一覧表.pdf', 'ファイル名B');
const m = S.mailFor({ kind: 'ichiran', ym: '2026-11', child: '平山 悠翔', officeName: 'さくら四日市', contactName: '今村' });
ok(m.subject === 'R8.11月　平〇悠〇様　利用者負担額一覧表', '件名');
ok(m.body.startsWith('さくら四日市 御中\n今村様\n') && !/平山|悠翔/.test(m.body + m.subject), '本文に実名なし');
ok(!/齊藤|星心会|TEL|soumu/.test(m.body), '署名なし');
const h = S.ichiranHtml({ ym: '2026-11', made_on: '2026-12-04', to_name: 'あけぼの学園', city_no: '242024', jukyusha_no: '0000033670', child: '市川 碧音', cost: 76798, service: '児発' }, 'bg.png');
ok(h.includes('令和8年12月4日') && h.includes('市〇碧〇') && !h.includes('碧音'), '一覧表に伏字');
ok((h.match(/>7</g) || []).length >= 1 && !/利用者負担額.*\d/.test(''), '一覧表');
// 状態
const D = {
  kanri: [{ child: 'A子', pattern: 'A' }, { child: 'B子', pattern: 'B', kanri_office_name: 'さくら', kanri_office_no: '1', partner_email: 'x@y.jp' }, { child: 'C子', pattern: 'B', kanri_office_name: 'X', partner_email: '' }, { child: 'D子', pattern: 'A' }],
  months: [], offices: [{ id: 3, name: 'みんトモ', contact_email: 'm@t.jp' }],
  results: [{ id: 9, child: 'A子', version: 1, result_kind: 3, lines: [{ office_id: 'leo' }, { office_id: '3', office_no: '245', name: 'みんトモ' }] }, { child: 'D子', version: 2, provisional: true, lines: [] }],
  sends: [{ child: 'B子', doc_kind: 'ichiran', status: 'sent', doc_version: 1, office_no: '1' }]
};
ok(S.childStatus(D, 'A子').state === 'ready', 'A 送信可');
ok(S.childStatus(D, 'B子').state === 'sent', 'B 送信済み');
ok(S.childStatus(D, 'C子').state === 'no_email', 'B 宛先なし');
ok(S.childStatus(D, 'D子').state === 'wait', '見込みは待ち');
D.sends.push({ child: 'A子', doc_kind: 'kekka', status: 'queued', doc_version: 1, office_no: '245' });
ok(S.childStatus(D, 'A子').state === 'queued', 'A 送信待ち');
D.sends.push({ child: 'A子', doc_kind: 'kekka', status: 'sent', doc_version: 1, office_no: '245', is_test: true });
ok(S.childStatus(D, 'A子').state === 'queued', 'テストは数えない');
D.months.push({ child: 'B子', result_kind: 2, leo_burden: 1273 });
ok(S.childStatus(D, 'B子').state === 'received', '受領');
// 画面側の決まりごと
const js = fs.readFileSync(path.join(root, 'leo_jogan_send.js'), 'utf8');
ok(!/soumu@/.test(js), 'soumu@ を使わない');
ok(/TEST_TO = 'rsaito@psr-seishinkai\.org'/.test(js), 'テストは rsaito@');
ok(/g\.jgOnListRendered = function/.test(js) && /prevHook\(ctx\)/.test(js), 'フックをチェーン');
const sql = fs.readFileSync(path.join(root, 'supabase/leo_jogan_send.sql'), 'utf8');
ok(/leo_jg_send_once/.test(sql) && /leo_jg_staff\(\)/.test(sql), '二重送信防止・権限');
ok(/【テスト】/.test(sql) && /rsaito@psr-seishinkai\.org/.test(sql), 'テストは rsaito@ に固定');
const idx = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
ok(idx.indexOf('leo_jogan_send.js') > idx.indexOf('jogan_uke_lib.js') && idx.indexOf('leo_jogan_send.js') > idx.indexOf('leo_jg_kanri.js'), '読み込み順');
console.log('jogan_send_check OK', n);
