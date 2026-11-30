// 保護者アンケートの返事待ちは、送ってから7日たつまでお知らせ・依頼に出さない（report.js / leo.js）
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const rep = fs.readFileSync(path.join(root, 'report.js'), 'utf8');
const pick = rep.slice(rep.indexOf('const SR_WAIT_DAYS'), rep.indexOf('async function srSurveyWaitFilter'));
const f = new Function(pick + '; return { srApplySurveyWait, srSurveyDays };')();
const sends = [{ child: '児童 A', term: '第2期', sent_at: '2026-11-26T00:18:53Z' }, { child: '児童B', term: '第4期', sent_at: '2026-11-27T00:19:20Z' }];
const L = () => [{ id: 1, title: '児童 Aさん　保護者アンケートの返事待ち（4日経過）' }, { id: 2, title: '児童Bさん　保護者アンケートの返事待ち（3日経過）' },
  { id: 3, title: '児童 Cさん　保護者アンケートの返事待ち（2日経過）', created_at: '2026-11-22T00:00:00Z' }, { id: 4, title: '児童 Eさん　本案の同意の返事待ち（3日経過）' }, { id: 5, title: '会議の準備' }];
const ids = d => f.srApplySurveyWait(L(), sends, d).map(x => x.id);
assert.deepStrictEqual(ids('2026-11-30'), [3, 4, 5]); // C は送った記録がないので題名2日＋届いてから8日＝10日
assert.deepStrictEqual(ids('2026-12-02'), [3, 4, 5]);
assert.deepStrictEqual(ids('2026-12-03'), [1, 3, 4, 5]);
assert.deepStrictEqual(ids('2026-12-04'), [1, 2, 3, 4, 5]);
assert.strictEqual(f.srApplySurveyWait(L(), sends, '2026-12-03')[0].title, '児童 Aさん　保護者アンケートの返事待ち（7日経過）');
const leo = fs.readFileSync(path.join(root, 'leo.js'), 'utf8');
const s = leo.indexOf('function leoSurveyWaitTooEarly'), early = new Function(leo.slice(s, leo.indexOf('\n}\n', s) + 2) + '; return leoSurveyWaitTooEarly;')();
assert.strictEqual(early({ title: '児童Aさん　保護者アンケートの返事待ち（6日経過）' }), true);
assert.strictEqual(early({ title: '児童Aさん　保護者アンケートの返事待ち（7日経過）' }), false);
assert.strictEqual(early({ title: '児童Aさん　原案の同意の返事待ち（2日経過）' }), false);
console.log('sr_survey_wait_test ok');
