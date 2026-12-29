// node tests/jogan_list_review_check.js — 他社が管理する児童の送信前確認（架空データ）
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const J = require(path.join(root, 'jogan_uke_lib.js'));
const S = require(path.join(root, 'leo_jogan_send.js'));

(async () => {
  let today = '2026-12-29', confirmed = false;
  const calls = [];
  const data = {
    leo_children: [{ name: '見本 児童', kind: '放デイ', city_no: '000000', jukyusha_no: '0000000001' }],
    leo_nikki: [
      { day: '2026-12-01', child: '見本 児童', kind: '利用', service: '放デイ', start_time: '15:00', end_time: '17:00', pick_driver: '職員X', drop_driver: '職員Y' },
      { day: '2026-12-02', child: '見本 児童', kind: '欠席', service: '放デイ' },
      { day: '2026-12-03', child: '見本 児童', kind: '利用', service: '放デイ', start_time: '15:00', end_time: '17:00', pick_driver: '保護者', drop_driver: '職員Y' }
    ],
    leo_jisseki: [
      { day: '2026-12-01', child: '見本 児童', status: '出席', start_time: '15:00', end_time: '17:00' },
      { day: '2026-12-02', child: '見本 児童', status: '欠席' },
      { day: '2026-12-03', child: '見本 児童', status: '出席', start_time: '15:00', end_time: '17:00' }
    ],
    leo_day_flags: [{ day: '2026-12-02', child: '見本 児童', absent_support: true }, { day: '2026-12-03', child: '見本 児童', holiday: true }],
    leo_events: [],
    leo_jg_kanri: [{ child: '見本 児童', pattern: 'B', kanri_office_name: '見本事業所', kanri_office_no: '1', partner_email: 'demo@example.com' }]
  };
  let failReview = false;
  const elements = {};
  const ctx = {
    console, URL, URLSearchParams, setTimeout, clearTimeout, Blob: function () {}, JGU: J,
    today: () => today,
    location: { href: 'http://localhost/', hash: '#leo/jogan_list' },
    document: {
      getElementById: id => elements[id] || null,
      createElement: () => ({ style: {}, addEventListener() {}, remove() {}, set innerHTML(v) { this.html = v; }, get innerHTML() { return this.html; } }),
      body: { appendChild(e) { if (!e.id) return; elements[e.id] = e; } },
      head: { appendChild() {} }, querySelectorAll: () => []
    },
    alert: m => calls.push(['alert', m]),
    confirm: () => true,
    sb: async (p, o) => {
      calls.push([p, o && o.method || 'GET']);
      if (p === 'rpc/leo_jgs_review') { if (failReview) throw new Error('read failed'); return { confirmed, holidays: [], parents: [] }; }
      if (p === 'rpc/leo_jgs_prepare') return 1;
      if (p === 'rpc/leo_jgs_send') return 'queued';
      if (o && o.method) throw new Error('unexpected write ' + p);
      const [t, qs] = p.split('?'), q = new URLSearchParams(qs || '');
      return JSON.parse(JSON.stringify((data[t] || []).filter(r => {
        let ok = true;
        q.forEach((v, k) => {
          if (k === 'day') { const op = v.slice(0, 3), val = v.slice(v.indexOf('.') + 1); if (op === 'gte' && r.day < val) ok = false; if (op === 'lte' && r.day > val) ok = false; }
          if (k === 'child' && v.startsWith('eq.') && r.child !== v.slice(3)) ok = false;
          if (k === 'name' && v.startsWith('eq.') && r.name !== v.slice(3)) ok = false;
        });
        return ok;
      })));
    }
  };
  ctx.window = ctx;
  ctx.URL = class extends URL { static createObjectURL() { return 'blob:demo'; } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'leo_jogan_send.js'), 'utf8').replace('async function htmlToPdf(html) {', 'async function htmlToPdf(html) { return { b64: "JVBERi", blob: {}, img: html };'), ctx);
  const A = ctx.leoJoganSend, child = '見本 児童';
  A._htmlToPdf = async html => ({ b64: 'JVBERi', blob: {}, img: html });

  let v = (await A.reviewMonth('2026-12', true)).child(child);
  const sub = 430 + 54 * 2 + 94 + 507 + 54;
  const shogu = Math.round(sub * 0.142);
  assert.strictEqual(v.base.cost, Math.floor((sub + shogu) * 1036 / 100));
  // 開所時間減算は事業所全体のもの。児童の利用時間だけでは止めない
  assert(!v.issues.some(i => i.day === '2026-12-03' && /6時間未満/.test(i.reason)));
  data.leo_jisseki[2].start_time = '10:00'; data.leo_jisseki[2].end_time = '17:00';
  v = (await A.reviewMonth('2026-12', true)).child(child);
  assert.strictEqual(v.issues.length, 0, JSON.stringify(v.issues));
  assert.strictEqual(v.confirmed, false);

  await A.open(child, '2026-12');
  assert.strictEqual(A._cur().pdf, null, '確定前はPDFを作らない');
  assert(elements.jgs_ov.innerHTML.includes('実績未確定'));

  today = '2027-01-04'; confirmed = true;
  await A.open(child, '2026-12');
  assert(A._cur().pdf, '確定後はPDFを作る');
  assert(elements.jgs_ov.innerHTML.includes('負担額の欄は空欄'));
  assert(!('burden' in A._cur().payload));

  // 送信直前に変わった記録は送らない
  elements.jgs_to_0 = { value: 'demo@example.com' };
  data.leo_nikki[0].pick_driver = '保護者';
  await A._send(0, false);
  assert(!calls.some(c => c[0] === 'rpc/leo_jgs_prepare'), '変更後は送らない');

  // 変更がなければ、保存済みの宛先へ送信待ちにする（テスト内のみ）
  await A.open(child, '2026-12');
  elements.jgs_to_0 = { value: 'demo@example.com' };
  await A._send(0, false);
  assert.strictEqual(calls.filter(c => c[0] === 'rpc/leo_jgs_send').length, 1);

  const base = A._cur() ? (await A.leoCostsForMonth('2026-12', true))[child] : null;
  const raw = { nikki: JSON.parse(JSON.stringify(data.leo_nikki)), jis: JSON.parse(JSON.stringify(data.leo_jisseki)), flags: JSON.parse(JSON.stringify(data.leo_day_flags)), kids: data.leo_children, events: [] };
  raw.flags = raw.flags.filter(f => f.day !== '2026-12-03');
  raw.nikki[2].start_time = raw.jis[2].start_time = '11:00';
  raw.flags[0].kosodate = true;
  raw.jis.push({ day: '2026-12-04', child, status: '出席', start_time: '15:00', end_time: '17:00' });
  raw.events.push({ day: '2026-12-07', child, kind: '利用' });
  raw.events.push({ day: '2026-12-08', child, kind: '利用', title: 'カレンダーで削除' });
  let issues = S.reviewIssues(child, raw, base, { parents: [{ child, confirm: '相違があります', comment: '12/1の記録を確認してください' }] }, '2026-12', today);
  assert(issues.some(i => i.day === '2026-12-03' && i.type === 'holiday'));
  assert(issues.some(i => i.day === '2026-12-02' && i.reason.includes('子育てサポート')));
  assert(issues.some(i => i.day === '2026-12-04' && i.level === 'block'));
  assert(issues.some(i => i.day === '2026-12-07' && i.level === 'check'));
  assert(!issues.some(i => i.day === '2026-12-08'));
  assert(issues.some(i => i.day === '2026-12-01' && i.type === 'parent'));
  raw.jis[0].status = '欠席';
  issues = S.reviewIssues(child, raw, base, {}, '2026-12', today);
  assert(issues.some(i => i.day === '2026-12-01' && i.level === 'block'));

  // 欠席時対応なしと記録した休みは確認済みとして扱う
  const rest = '2026-12-08';
  raw.events.push({ day: rest, child, kind: '休み', title: '休み' });
  assert(S.reviewIssues(child, raw, base, {}, '2026-12', today).some(i => i.day === rest));
  const noSupport = { day: rest, child, absent_support: false, holiday: false, kosodate: false, absent_note: '欠席時対応なし：事前に休みと聞いていた日' };
  raw.flags.push(noSupport);
  data.leo_day_flags.push(noSupport);
  data.leo_events.push({ day: rest, child, kind: '休み', title: '休み' });
  const after = (await A.reviewMonth('2026-12', true)).child(child);
  assert(!after.issues.some(i => i.day === rest));
  assert.strictEqual(S.reviewIssues(child, raw, base, {}, '2026-12', today).filter(i => i.day === rest).length, 0);
  assert.strictEqual(S.reviewIssues(child, raw, base, { parents: [{ child, comment: '12/1と12/3のお昼代が入っていません。' }] }, '2026-12', today).filter(i => i.type === 'parent').length, 0);
  assert.strictEqual(S.reviewIssues(child, raw, base, { parents: [{ child, comment: '12/1のお昼代が入っていません。送迎も違います。' }] }, '2026-12', today).filter(i => i.type === 'parent').length, 1);

  failReview = true;
  await assert.rejects(A.reviewMonth('2026-12', true));
  assert(!calls.some(c => /2026-11/.test(String(c[0]))), '前月の記録を読まない');

  const html = S.ichiranHtml({ ym: '2026-12', made_on: '2027-01-04', to_name: '見本事業所', city_no: '000000', jukyusha_no: '0000000001', child, cost: 12345, service: '放デイ', burden: 999 }, 'bg.png');
  assert(!html.includes('>999<') && !html.includes('top:' + S.IC.jnoY + 'pt;font-size:10pt">9'));
  console.log('jogan_list_review_check ok');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
