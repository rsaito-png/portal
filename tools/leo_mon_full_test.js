// 個別支援計画のカード「1. 保護者アンケート」：設問ごとの答えを全部出す（200文字で切らない・数字の評価も出す）
// node tools/leo_mon_full_test.js
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'leo.js'), 'utf8');
const hog = fs.readFileSync(path.join(__dirname, '..', 'hogosha.html'), 'utf8');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const blk = src.match(/const MON_QS = [\s\S]*?\n}\n/);
const { planMonSurveyHtml, MON_QS } = new Function('esc', blk[0] + '\nreturn { planMonSurveyHtml, MON_QS };')(esc);

// 設問の順番と文言が保護者のフォーム（hogosha.html）と同じ
const formQs = [...hog.match(/const MON = \[([\s\S]*?)\];/)[1].matchAll(/\['(\w+)', '([^']+)'/g)].map(m => [m[1], m[2]]);
ok(JSON.stringify(formQs) === JSON.stringify(MON_QS), '設問はフォームと同じ ' + JSON.stringify(MON_QS.map(x => x[0])));

const long = '（見本）'.repeat(80); // 320文字
const html = planMonSurveyHtml({ submitted_at: '2026-12-04T03:00:00+09:00', answers: { grade: '年中', adl: 3, body: 4, free1: '（見本）着替えはひとりでできる', emo: 2, env: 3, free2: '', comm: 3, social: 2, free3: '（見本）1行目\n2行目<script>', change: long, wish: '（見本）友だちと遊びたい' } });
ok(html.includes('回答 2026/12/4'), '回答日の行はそのまま');
for (const l of ['現在の学年/年齢', 'ADL（日常生活動作）の自立度', '身体のコントロールと感覚の安定', '情緒の安定と自己統制', '環境への適応と理解', '意思疎通と自己表現', '対人関係と集団適応', '直近6ヶ月の顕著な変容（成長や新たな課題）', '家庭での困りごと・次期支援計画への要望']) ok(html.includes('<div style="font-weight:bold">' + l + '</div>'), '設問 ' + l);
ok(/>3<\/div>/.test(html) && />4<\/div>/.test(html) && />2<\/div>/.test(html), '数字の評価も出す');
ok(html.includes(long), '長い答えも切らない');
ok((html.match(/自由記述欄/g) || []).length === 2, '空の自由記述欄は出さない');
ok(html.includes('1行目\n2行目') && html.includes('white-space:pre-wrap'), '改行はそのまま');
ok(!html.includes('<script>') && html.includes('&lt;script&gt;'), '文字はエスケープ');
ok(html.indexOf('現在の学年/年齢') < html.indexOf('ADL（') && html.indexOf('対人関係と集団適応') < html.indexOf('家庭での困りごと'), 'フォームの順番');
ok(!src.includes(".join('／')).slice(0, 200)"), '古い200文字で切る表示はない');
ok(src.includes("mon && mon.via === 'アセスメントシート' ? `<p><small>初回なので、アセスメントシートの返事を保護者アンケートの回答としています"), 'アセスメントシートの場合の表示はそのまま');
ok(src.includes(": mon ? planMonSurveyHtml(mon) : '<p class=\"note\">まだ回答がありません。</p>'"), 'カードで新しい表示を使う');
console.log(fails ? fails + ' 件失敗' : 'leo_mon_full_test ok');
process.exit(fails ? 1 : 0);
