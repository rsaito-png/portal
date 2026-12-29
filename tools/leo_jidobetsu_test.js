// 児童別表示の合計が、実績記録（leoChildMonth）と送迎のルール、実費表のお昼・おやつと一致すること。
// node tools/leo_jidobetsu_test.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const M = require('../leo_meal.js');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const leo = read('leo.js');
const between = (src, a, b) => src.slice(src.indexOf(a), src.indexOf(b));

// leo.js の isTrip と同じ式。ここを写して、画面側が別ルールになっていないことを見る。
const isTrip = d => !!d && !/送迎なし|保護者|なし/.test(d);
assert.ok(leo.includes('const isTrip = d => !!d && !/送迎なし|保護者|なし/.test(d)'));
['職員X', '齊藤連', '母の迎え'].forEach(n => assert.strictEqual(M.leoTripMark(n), isTrip(n), n));
['', '保護者', '送迎なし', 'なし', '保護者送迎'].forEach(n => assert.strictEqual(M.leoTripMark(n), false, n));
assert.strictEqual(M.LEO_LUNCH_YEN, 300);
assert.ok(read('supabase/leo_jippi_from_nikki.sql').includes('select 300'), '昼食は実費と同じ300円');

const month = '2026-11';
const useDays = [2, 3, 5, 6, 9, 10, 12];
const jisseki = [];
const nikki = [];
const meals = [];
useDays.forEach((n, i) => {
  const day = month + '-' + String(n).padStart(2, '0');
  const start = i % 2 ? '14:45:00' : '10:00';
  const end = i % 2 ? '17:00' : '13:00';
  jisseki.push({ day, child: '児童C', status: '出席', start_time: start, end_time: end, source: 'ポータル' });
  nikki.push({ day, child: '児童 C', kind: '利用', row_no: n, service: '児発', start_time: '09:00', end_time: '12:00', pick_driver: '職員X', drop_driver: '職員Y', meal: 'あり', snack: '' });
  meals.push({ day, child: '児童C', meal: 'あり', snack: 'なし', snack_yen: null, day_note: n === 5 ? '（見本）静かに過ごせた' : '' });
});
jisseki.push({ day: month + '-04', child: '児童C', status: '欠席', start_time: '10:00', end_time: '13:00', source: 'ポータル' });
nikki.push({ day: month + '-04', child: '児童C', kind: '欠席', row_no: 40, service: '児発', start_time: '10:00', end_time: '13:00', pick_driver: '職員X', drop_driver: '職員Y' });
jisseki.push({ day: '2026-10-31', child: '児童C', status: '出席', start_time: '10:00', end_time: '12:00' });
meals.push({ day: '2026-10-31', child: '児童C', meal: 'あり', snack: 'あり', snack_yen: 500, day_note: '' });
jisseki.push({ day: month + '-02', child: '児童A', status: '出席', start_time: '15:00', end_time: '17:30' });
nikki.push({ day: month + '-02', child: '児童A', kind: '利用', row_no: 2, service: '放デイ', pick_driver: '職員Y', drop_driver: '保護者', start_time: '15:00', end_time: '17:30' });
meals.push({ day: month + '-02', child: '児童A', meal: 'なし', snack: 'あり', snack_yen: '150', day_note: '' });
jisseki.push({ day: month + '-08', child: '児童A', status: '出席', start_time: '10:00', end_time: '12:00' });
nikki.push({ day: month + '-08', child: '児童A', kind: '利用', row_no: 8, service: '放デイ', pick_driver: '送迎なし', drop_driver: '送迎なし', start_time: '10:00', end_time: '12:00' });
meals.push({ day: month + '-08', child: '児童A', meal: 'あり', snack: 'なし', snack_yen: null, day_note: '' });

function expectFromJisseki(child, burden) {
  const base = M.leoChildMonth(child, month, jisseki, nikki, meals);
  let lunch = 0, snack = 0, pick = 0, drop = 0;
  base.days.forEach(d => {
    if (d.meal === 'あり') lunch += M.LEO_LUNCH_YEN;
    if (d.snack === 'あり') snack += Number(d.snack_yen || 0);
    if (d.status !== '欠席') {
      if (isTrip(d.pick_driver)) pick += 1;
      if (isTrip(d.drop_driver)) drop += 1;
    }
  });
  return { use: base.use, abs: base.abs, lunch, snack, pick, drop, burden, total: lunch + snack + burden, days: base.days };
}

const exp = expectFromJisseki('児童C', 2589);
assert.strictEqual(exp.use, 7);
assert.strictEqual(exp.abs, 1);
assert.strictEqual(exp.pick, 7);
assert.strictEqual(exp.drop, 7);
assert.strictEqual(exp.lunch, 2100);
assert.strictEqual(exp.snack, 0);
assert.strictEqual(exp.total, 4689);

const sheet = M.leoJidoBetsu('児童 C', month, jisseki, nikki, meals, { burden: 2589 });
assert.strictEqual(sheet.use, exp.use);
assert.strictEqual(sheet.abs, exp.abs);
assert.strictEqual(sheet.pick, exp.pick);
assert.strictEqual(sheet.drop, exp.drop);
assert.strictEqual(sheet.lunch, exp.lunch);
assert.strictEqual(sheet.snack, exp.snack);
assert.strictEqual(sheet.burden, 2589);
assert.strictEqual(sheet.total, exp.total);
assert.strictEqual(sheet.era, '令和8年11月');
assert.strictEqual(sheet.days.length, exp.days.length);
sheet.days.forEach(d => {
  const src = exp.days.find(x => x.day === d.day);
  assert.ok(src, d.day);
  if (d.absent) {
    assert.strictEqual(d.start, '');
    assert.strictEqual(d.end, '');
    assert.strictEqual(d.pick, false);
    assert.strictEqual(d.drop, false);
    assert.strictEqual(d.status, '欠席');
  } else {
    assert.strictEqual(d.start, M.leoJidoHm(src.start_time));
    assert.strictEqual(d.end, M.leoJidoHm(src.end_time));
    assert.notStrictEqual(d.start, '09:00', '時刻は実績記録（jisseki）を優先');
  }
});
assert.strictEqual(sheet.days.find(d => d.day === month + '-03').start, '14:45');
assert.strictEqual(sheet.days.find(d => d.day === month + '-02').start, '10:00');
assert.ok(!sheet.days.some(d => d.day.startsWith('2026-10')));

const other = expectFromJisseki('児童A', 1000);
const sheetA = M.leoJidoBetsu('児童A', month, jisseki, nikki, meals, { burden: '1000' });
assert.strictEqual(sheetA.use, other.use);
assert.strictEqual(sheetA.abs, other.abs);
assert.strictEqual(sheetA.pick, 1, '保護者・送迎なしは送迎に数えない');
assert.strictEqual(sheetA.drop, 0);
assert.strictEqual(sheetA.lunch, 300);
assert.strictEqual(sheetA.snack, 150);
assert.strictEqual(sheetA.total, other.total);
assert.notStrictEqual(sheetA.total, sheet.total, '児童を変えると合計が変わる');
assert.notStrictEqual(sheetA.use, sheet.use);

const html = M.leoJidoHtml({ month, child: '児童C', names: ['児童A', '児童C'], service: '児童発達支援', sheet });
const attrs = {};
html.replace(/data-(use|abs|pick|drop|lunch|snack|burden|total)="(\d+)"/g, (_, k, n) => { attrs[k] = Number(n); return _; });
assert.deepStrictEqual(attrs, { use: sheet.use, abs: sheet.abs, pick: sheet.pick, drop: sheet.drop, lunch: sheet.lunch, snack: sheet.snack, burden: sheet.burden, total: sheet.total });
assert.ok(html.includes('サービス提供実績のご確認　レオ'));
assert.ok(html.includes('class="jd-bar"'));
assert.ok(html.includes('令和8年11月'));
assert.ok(html.includes('児童発達支援'));
assert.ok(html.includes('ご利用日数') && html.includes('<b>7日</b>'));
assert.ok(html.includes('欠席') && html.includes('<b>1日</b>'));
assert.ok(html.includes('行き <b>7回</b>'));
assert.ok(html.includes('帰り <b>7回</b>'));
assert.ok(html.includes('2,100円'));
assert.ok(html.includes('0円'));
assert.ok(html.includes('2,589円'));
assert.ok(html.includes('class="jd-total">4,689円') || html.includes('jd-total">4,689円'));
assert.ok(!html.includes('内容に相違がないかご確認ください'), '確認の注釈は出さない');
assert.ok(html.includes('jd-child"><select'), 'お子さまのマスが児童の選択');
assert.ok(html.includes('<th>送迎（行き）</th>') && html.includes('<th>備考</th>'));
assert.ok(html.includes('11月2日') && html.includes('300円'));
assert.ok(html.includes('jd-abs'));
const absRow = html.split('<tr class="jd-abs">')[1].split('</tr>')[0];
assert.ok(absRow.includes('欠席') && absRow.includes('11月4日'));
assert.ok(!absRow.includes(':'), '欠席の行に時刻を出さない');
assert.ok(!absRow.includes('○') && !absRow.includes('送迎'), '欠席の行に送迎を出さない');
assert.ok(!html.includes('kakunin'));
assert.ok(!html.includes('leo_confirm'));
assert.ok(!html.includes('jd-kk'), 'お子さまを選んだ画面には確認一覧を出さない');
assert.ok(!html.includes('内容に相違ありません'));
const htmlFix = M.leoJidoHtml({ month, child: '児童C', names: ['児童C'], service: '児童発達支援', sheet, dayLink: day => '#leo/nikki?day=' + day });
assert.ok(htmlFix.includes('class="jd-daylink"') && htmlFix.includes('#leo/nikki?day=' + month + '-'));
assert.ok(!html.includes('jd-daylink'), '日付リンクは指定したときだけ');
const htmlA = M.leoJidoHtml({ month, child: '児童A', names: ['児童A', '児童C'], service: '放課後等デイサービス', sheet: sheetA });
assert.ok(htmlA.includes('1,450円'));
assert.ok(htmlA.includes('放課後等デイサービス'));
assert.ok(!htmlA.includes('4,689円'));

// 実費の日別があるときは日誌より実費を正にする（日誌が空でも金額が出る／日誌が多くても実費に合わせる）
const feeDays = [
  { day: month + '-02', child: '児童C', lunch: 300, snack: 0 },
  { day: month + '-03', child: '児童C', lunch: 300, snack: 0 },
  { day: month + '-05', child: '児童C', lunch: 300, snack: 0 },
  { day: month + '-06', child: '児童C', lunch: 300, snack: 0 },
  { day: month + '-09', child: '児童C', lunch: 300, snack: 0 },
  { day: month + '-10', child: '児童C', lunch: 300, snack: 0 },
];
const fromJippi = M.leoJidoBetsu('児童 C', month, jisseki, nikki, meals, {
  burden: 2589, jippiFound: true, jippiLunch: 1800, jippiSnack: 0, jippiDays: feeDays,
});
assert.strictEqual(fromJippi.lunch, 1800, '日別の合計をお昼代にする');
assert.strictEqual(fromJippi.snack, 0);
assert.strictEqual(fromJippi.use, 7);
assert.strictEqual(fromJippi.days.find(d => d.day === month + '-02').lunch, 300);
assert.strictEqual(fromJippi.days.find(d => d.day === month + '-12').lunch, 0, '日別の無い利用日は空');
const htmlJ = M.leoJidoHtml({ month, child: '児童C', names: ['児童C'], sheet: fromJippi });
assert.ok(htmlJ.includes('1,800円'));
assert.ok(htmlJ.includes('4,389円'));
assert.ok(!htmlJ.includes('2,100円'), '日誌の7日分は使わない');

// 日別が無いときは月合計だけ出し、各日の欄は空
const monthOnly = M.leoJidoBetsu('児童C', month, jisseki, nikki, meals, {
  burden: 0, jippiFound: true, jippiLunch: 1800, jippiSnack: 0, jippiDays: [],
});
assert.strictEqual(monthOnly.lunch, 1800);
assert.strictEqual(monthOnly.snack, 0);
assert.ok(monthOnly.days.every(d => d.lunch === 0 && d.snack === 0), '月合計だけのときは日の欄を埋めない');

// 実費の行があって0円なら、日誌に「あり」があっても0円（実費が正）
const zeroJippi = M.leoJidoBetsu('児童C', month, jisseki, nikki, meals, {
  burden: 0, jippiFound: true, jippiLunch: 0, jippiSnack: 0,
});
assert.strictEqual(zeroJippi.lunch, 0);
assert.strictEqual(zeroJippi.snack, 0);

const view = between(leo, 'function leoJippiAmt', '// 保護者の実績確認');
assert.ok(view.includes('leoLoadJissekiMonth'), '実績記録と同じ読み込み');
assert.ok(view.includes('leoJidoBetsu'));
assert.ok(view.includes('filingTripDrivers'));
assert.ok(view.includes('leo_jippi?ym='), '利用者負担は実費請求の金額');
assert.ok(view.includes('leo_jippi_day?ym='), 'お昼代・おやつ代は実費の日別');
assert.ok(view.includes('jippiDays'), '実費の日別を児童別表示へ渡す');
assert.ok(!view.includes("status === '出席'"), '日数を画面側で数え直さない');
assert.ok(view.includes('jdConfirmPack') && view.includes('rpc/leo_confirm_make_links'), '確認リンクを既存RPCで作る');
assert.ok(view.includes("dayLink: day => '#leo/nikki?day='"));
assert.ok(view.includes('jdCopyLine'));
assert.ok(view.includes('よろしくお願いいたします。'));
assert.ok(!view.includes('確認画面からお支払い'));
assert.ok(!view.slice(view.indexOf('async function jdCopyLine')).split('\nasync function ')[0].includes('jiFn'), 'コピーでは支払いリンクを作らない');
assert.ok(!view.includes('お支払いはこちらからお願いします'));
assert.ok(!view.includes('（支払いリンク未作成）'));
assert.ok(view.includes('pay_link,pay_link_amount'), '実費の支払いリンクを読む');
const box = between(leo, 'function jdConfirmHtml', 'let JD_DEMO_PAY');
assert.ok(box.includes('保護者へ送る'));
assert.ok(box.includes('>コピー<') && box.includes('jdCopyLine'), 'コピーボタン');
assert.ok(box.includes('公式LINEを開く') && box.includes('https://chat.line.biz/'), '公式LINEへのリンク');
assert.ok(view.includes('jdStatusText') && view.includes('まだ送っていません') && view.includes('送りました（返事待ち）') && view.includes("return '確認済み'"));
assert.ok(!view.includes('確認済み・支払いまだ') && !view.includes('確認・支払い済み'));
assert.ok(view.includes('rpc/leo_confirm_mark_sent'), 'コピーした瞬間に送信を記録');
assert.ok(!box.includes('確認：未確認') && !box.includes('実費：'));
assert.ok(!box.includes('公式LINEにコピーして送ってください'));
assert.ok(!box.includes('支払いリンク未作成'));
assert.ok(!box.includes('LINE文面（確認＋支払い）'));
assert.ok(!box.includes('確認リンクだけ'));
assert.ok(!box.includes('支払いリンクを作る') && !box.includes('実費の画面を開く') && !box.includes('保護者の画面を開く'));
assert.ok(between(leo, 'async jisseki()', '// 保護者の実績確認').includes('leoLoadJissekiMonth'));
assert.ok(between(leo, 'async jisseki()', 'LEO_VIEWS.kakunin').includes('rpc/leo_record_span'));
assert.ok(leo.includes('href="#leo/jidobetsu"') && leo.includes('onclick="jdFromJisseki()"'), '実績記録に入口');
assert.ok(read('leo_jissekihyo.js').includes('href="#leo/jidobetsu"'));
assert.ok(!read('kakunin.html').includes('jidobetsu'), '保護者ページは変えない');

global.window = {};
require('../config.js');
const office = global.window.PORTAL_CONFIG.offices.find(o => o.id === 'leo');
const tile = office.tiles.find(t => t[1] === 'サービス提供実績記録');
assert.strictEqual(tile[2], '#leo/jidobetsu');
assert.strictEqual(tile[6], '児発管');
assert.ok(!office.tiles.some(t => t[1] === 'サービス提供実績記録' && t[2] !== '#leo/jidobetsu'), '同じ名前の別ボタンはない');
assert.ok(office.groups[1][2].includes('サービス提供実績記録'));
assert.ok(office.groups[1][2].indexOf('サービス提供実績記録') + 1 === office.groups[1][2].indexOf('実績記録（請求元）'), '請求元のとなり');
assert.ok(office.who[0][1].includes('サービス提供実績記録'), 'ホームは中村友香担当');
assert.ok(office.who[0][1].indexOf('受給者証の入力（保護者から）') < office.who[0][1].indexOf('サービス提供実績記録'), '受給者証は1行目、サービス提供実績記録は2行目');
assert.ok(office.who[1][1].includes('サービス提供実績記録表'), '事務担当の記録表はそのまま');
assert.strictEqual(office.who[1][1].filter(n => n === 'サービス提供実績記録').length, 0, '事務担当には同名の入口を置かない');
assert.ok(read('index.html').includes('leo.js?v=20261229jdk2'));
assert.ok(read('index.html').includes('leo_meal.js?v=20261229jdk2'));
assert.ok(read('index.html').includes("var BUILD = '20261229jdk2'"));
assert.ok(read('index.html').includes('pc-scale.js?v=20261212notice1'));
assert.ok(read('index.html').includes('config.js?v=20261229soumu1'));
assert.ok(leo.includes('>サービス提供実績記録</a>'), '実績記録の画面の上に入口');

assert.strictEqual(M.leoJidoConfirmMd('2026-12-28T16:30:00Z'), '12/29', '日付は日本時間');
assert.strictEqual(M.leoJidoConfirmMd('2026-12-09T00:10:00+09:00'), '12/9', 'ゼロ埋めしない');
assert.strictEqual(M.leoJidoConfirmWhen('2026-12-28T16:30:00Z'), '12/29 1:30', '日時は日本時間');
assert.strictEqual(M.leoJidoConfirmWhen('2026-12-09T00:10:00+09:00'), '12/9 0:10', '日付はゼロ埋めしない');
assert.strictEqual(M.leoJidoConfirmWhen('2026-12-29T00:23:45.984159+00:00'), '12/29 9:23', '返事の時刻も日本時間');
assert.strictEqual(M.leoJidoConfirmWhen('2026-11-24T19:11:25.146847+00:00'), '11/25 4:11', '相違の返事も日本時間');
assert.strictEqual(M.leoJidoConfirmSide('内容に相違ありません'), 'ok');
assert.strictEqual(M.leoJidoConfirmSide('相違があります'), 'diff', '保存値は相違があります');
assert.strictEqual(M.leoJidoConfirmSide('内容に相違あります'), 'diff');
const latest = M.leoJidoConfirmLatest([
  { id: 1, token: 't1', confirm: '相違があります', submitted_at: '2026-12-10T01:00:00Z' },
  { id: 2, token: 't1', confirm: '内容に相違ありません', submitted_at: '2026-12-28T16:30:00Z' },
]);
assert.strictEqual(latest.t1.confirm, '内容に相違ありません', '同じ子は最新の返事');
const namesJa = ['児童C', '児童A'].sort((a, b) => a.localeCompare(b, 'ja'));
const rows = M.leoJidoConfirmRows(namesJa, [
  { token: 'tA', child: '児童 A' },
  { token: 'tC', child: '児童C' },
], [
  { id: 1, token: 'tA', confirm: '内容に相違ありません', comment: null, submitted_at: '2026-12-28T16:30:00Z' },
  { id: 2, token: 'tC', confirm: '相違があります', comment: '10/19(月)は欠席しました', submitted_at: '2026-12-20T03:00:00Z' },
]);
assert.deepStrictEqual(rows.map(r => r.name), namesJa);
assert.deepStrictEqual(rows.find(r => r.name === '児童A'), { name: '児童A', ok: '12/29 1:30', diff: '', note: '' });
assert.deepStrictEqual(rows.find(r => r.name === '児童C'), { name: '児童C', ok: '', diff: '12/20 12:00', note: '10/19(月)は欠席しました' });
const blankRows = M.leoJidoConfirmRows(['児童B'], [{ token: 'tB', child: '児童B' }], []);
assert.deepStrictEqual(blankRows, [{ name: '児童B', ok: '', diff: '', note: '' }], '未回答は空欄');
const htmlBlank = M.leoJidoHtml({
  month, child: '', names: namesJa, confirmRows: rows,
});
assert.ok(htmlBlank.includes('選んでください'));
assert.ok(htmlBlank.includes('class="jd-kk"'));
assert.ok(htmlBlank.includes('<th>利用者</th><th>内容に相違ありません</th><th>内容に相違あります</th>'));
assert.ok(htmlBlank.indexOf('利用者負担') < htmlBlank.indexOf('class="jd-kk"'), '確認一覧は利用者負担の下');
assert.ok(htmlBlank.includes('jd-kk-name">児童A') && htmlBlank.includes('12/29 1:30'));
assert.ok(htmlBlank.includes('12/20 12:00') && htmlBlank.includes('10/19(月)は欠席しました'), '相違ありは日時と相違点');
assert.ok(!htmlBlank.includes('○'), '未回答に○を使わない');
assert.ok(!M.leoJidoHtml({ month, child: '児童C', names: namesJa, sheet, confirmRows: rows }).includes('jd-kk'), '選択後は渡しても出さない');
assert.ok(view.includes('leo_confirm_links?month=eq.${JD_MONTH}&select=token,child,month'), 'その月の確認リンクを読む');
assert.ok(view.includes('leo_confirmations?select=id,token,confirm,comment,submitted_at'), '返事と日付と相違点を読む');
assert.ok(view.includes('leoJidoConfirmRows'));
assert.ok(!view.slice(view.indexOf('if (!JD_CHILD)'), view.indexOf('const html = leoJidoHtml')).includes('leo_confirm_make_links'), '一覧表示ではリンクを作らない');
assert.ok(read('index.html').includes('table.jd-kk th{background:#3d5a7a;color:#fff'));
assert.ok(read('index.html').includes('td.jd-kk-name{background:#dfe6ee'));
assert.ok(read('index.html').includes('table.jd-kk{margin-top:14px'));
assert.ok(read('index.html').includes('.jd-kk-note{display:block'), '相違の文章は折り返す');

{
  const start = view.indexOf('function leoJippiAmt');
  const end = view.indexOf('function jdMatchLink');
  eval(view.slice(start, end));
  const url = 'https://example.test/kakunin.html?t=demoonly';
  const noFee = leoKakuninLineText('児童A', '2026-11', url);
  const fee = leoKakuninLineText('児童A', '2026-11', url, { lunch: 100, snack: 90, burden: 190, pay_link: 'https://square.link/u/demo' });
  const want = 'レオです。児童Aさんの11月分のご利用実績の確認をお願いします。\n\n下のリンクを開いて、内容をご確認ください。\n\n' + url + '\n\nよろしくお願いいたします。\n\nレオ';
  assert.strictEqual(noFee, want);
  assert.strictEqual(fee, want);
  assert.ok(!fee.includes('square') && !fee.includes('お支払い'));
}
{
  const kk = read('kakunin.html');
  assert.ok(!kk.includes('お支払いページを開く') && !kk.includes('id="jippi-burden"') && !kk.includes('利用料（利用者負担額）'));
  const start = kk.indexOf('const yen =');
  const end = kk.indexOf('async function load');
  const esc = s => String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  eval(kk.slice(start, end));
  const meal = jippiHtml({ found: true, lunch: 100, snack: 90, burden: 4600, total: 4790, pay_link: 'https://square.link/u/demo' });
  assert.ok(meal.includes('お昼代') && meal.includes('100円') && meal.includes('おやつ代') && meal.includes('90円'));
  assert.ok(!meal.includes('4,600') && !meal.includes('お支払い') && !meal.includes('square.link') && !meal.includes('合計') && !meal.includes('利用者負担') && !meal.includes('id="jippi-burden"'));
  const none = jippiHtml({ found: true, lunch: 0, snack: 0, burden: 4600, total: 4600, pay_link: 'https://square.link/u/demo' });
  assert.strictEqual(none, '');
}

console.log('leo_jidobetsu_test: ok');
