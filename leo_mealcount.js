// レオの食事人数（月カレンダー）。カレンダーの「利用」と職員シフトから自動で数える。
// 中村友香のレオホームだけ、月間カレンダーのすぐ下に出す。新しいボタンは作らない。
// データベースは変えない。読むのは leo_events と staff_shift_get。
//
// 子ども: その日の画面に出る「利用」のうち、昼食 11:00〜13:00 にいる子。
//   区間は 11:00 以上 13:00 未満。11:00ちょうどに来る子は数える。
//   13:00ちょうどに来る子は数えない（昼食の終わり。2027年1月に例はない）。
//   13:00ちょうどに帰る子は、それまで昼食時間にいるので数える。
//   お弁当・おにぎりを持参する子は外す（名前・題・備考）。
//   画面に出ない行（source=portal で「カレンダーで削除」）と、休み・欠席の子は数えない。
// おとな: 開所日はゆか先生（中村 友香）がいるものとして1人。れん先生（齊藤 連）は数えない。
//   さち先生（横田 祥）は月曜日は数えない。ほかの職員は、勤務が 11:00〜13:00 に少しでもかかれば数える。
//   職員の区間も 11:00 以上 13:00 未満。12:00開始は数える。13:00ちょうど開始は数えない。
// 土日・日本の祝日・休所の日は空欄。子どもが0の開所日は「おとな」だけ出す。
(function (g) {
  const LUNCH_START = 11 * 60; // 11:00 を含む
  const LUNCH_END = 13 * 60;   // 13:00 は含まない
  const CAL_DEL = 'カレンダーで削除';
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const nk = s => String(s || '').normalize('NFKC').replace(/[\s　]/g, '');
  const staffKey = s => nk(s).replace(/(先生|さん)$/u, '');

  function minOf(t) {
    const m = String(t || '').trim().match(/^(\d{1,2}):(\d{2})/);
    if (!m) return null;
    const h = +m[1], mi = +m[2];
    if (h > 23 || mi > 59) return null;
    return h * 60 + mi;
  }
  // 11:00ちょうど開始は含む。13:00ちょうど開始は含まない。終わりが11:00ちょうどは含まない。
  function overlapsLunch(start, end) {
    const s = minOf(start);
    if (s == null) return false;
    const e = minOf(end);
    const endMin = e == null ? s : e;
    return s < LUNCH_END && endMin > LUNCH_START;
  }
  function ymdParts(day) {
    const p = String(day || '').slice(0, 10).split('-').map(Number);
    if (p.length < 3 || !p[0] || !p[1] || !p[2]) return null;
    return p;
  }
  function dowMon0(day) {
    const p = ymdParts(day);
    if (!p) return -1;
    return (new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay() + 6) % 7;
  }
  function addDays(day, n) {
    const p = ymdParts(day);
    if (!p) return '';
    return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10);
  }
  function monthRange(ym) {
    const [y, m] = String(ym || '').split('-').map(Number);
    if (!y || !m) return { from: '', to: '', last: 0 };
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(last)}`, last, y, m };
  }
  function shiftMonth(ym, delta) {
    const [y, m] = String(ym || '').split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
  }
  function holidaysOf(opt) {
    if (opt && opt.holidays) return opt.holidays;
    if (typeof JP_HOLIDAYS !== 'undefined' && JP_HOLIDAYS) return JP_HOLIDAYS;
    if (g.JP_HOLIDAYS) return g.JP_HOLIDAYS;
    return new Set();
  }
  function isHidden(e) {
    if (!e) return true;
    if (typeof leoCalHidden === 'function') return leoCalHidden(e);
    return e.source === 'portal' && (e.title === CAL_DEL || e.note === CAL_DEL);
  }
  function bringsOwnLunch(e) {
    const s = [e && e.child, e && e.title, e && e.note].map(x => String(x || '')).join(' ');
    return /おにぎり|お弁当|おむすび|弁当/.test(s);
  }
  function isRen(name) {
    const k = staffKey(name);
    return k === '連' || k === 'れん' || /^(齊藤|斎藤|斉藤|齋藤)連$/.test(k);
  }
  function isYuka(name) {
    const k = staffKey(name);
    return k === '友香' || k === 'ゆか' || k === '中村友香';
  }
  function isSachi(name) {
    const k = staffKey(name);
    return k === '祥' || k === 'さち' || k === '横田祥';
  }
  function isClosedDay(day, events, holidays) {
    const w = dowMon0(day);
    if (w === 5 || w === 6) return true;
    const H = holidays || new Set();
    if (typeof H.has === 'function' && H.has(String(day).slice(0, 10))) return true;
    return (events || []).some(e => e && e.kind === '休所' && String(e.day).slice(0, 10) === day && !isHidden(e));
  }
  function visibleEvents(events) {
    let evs = (events || []).filter(e => e && !isHidden(e));
    const seen = new Set();
    evs = evs.filter(e => {
      if (e.kind !== '利用' || e.source !== 'kata' || !e.child) return true;
      const k = [e.day, nk(e.child), e.start_time || '', e.end_time || ''].join('|');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    return evs;
  }
  function childNames(e) {
    if (e.kids && e.kids.length) return e.kids.filter(Boolean);
    return e.child ? [e.child] : [];
  }
  function lunchChildren(day, events) {
    const evs = visibleEvents(events).filter(e => String(e.day).slice(0, 10) === day);
    const absent = new Set();
    evs.filter(e => e.kind === '休み').forEach(e => childNames(e).forEach(n => absent.add(nk(n))));
    const names = [];
    const seen = new Set();
    evs.filter(e => e.kind === '利用').forEach(e => {
      if (!overlapsLunch(e.start_time, e.end_time)) return;
      if (bringsOwnLunch(e)) return;
      childNames(e).forEach(n => {
        const k = nk(n);
        if (!k || seen.has(k) || absent.has(k)) return;
        seen.add(k);
        names.push(n);
      });
    });
    return names;
  }
  function staffSlotsOverlap(slots) {
    return (slots || []).some(s => overlapsLunch(s.start || s.start_time, s.end || s.end_time));
  }
  function adultCount(day, shift, events, holidays) {
    if (isClosedDay(day, events, holidays)) return 0;
    let n = 1; // 開所日はゆか先生
    const monday = dowMon0(day) === 0;
    const rows = typeof shiftDay === 'function' ? shiftDay(shift, day) : ((shift && shift._dayRows && shift._dayRows[day]) || []);
    (rows || []).forEach(c => {
      if (!c || !c.slots || !c.slots.length) return;
      if (c.state === 'off' || c.state === 'hol' || c.state === 'none') return;
      if (isYuka(c.name) || isRen(c.name)) return;
      if (monday && isSachi(c.name)) return;
      if (typeof leoListedStaff === 'function' && !leoListedStaff(c.name)) return;
      if (staffSlotsOverlap(c.slots)) n += 1;
    });
    return n;
  }
  function dayCount(day, pack) {
    const events = (pack && pack.events) || [];
    const holidays = holidaysOf(pack);
    if (isClosedDay(day, events, holidays)) return { day, closed: true, children: 0, adults: 0, childNames: [] };
    const kids = lunchChildren(day, events);
    return { day, closed: false, children: kids.length, adults: adultCount(day, pack && pack.shift, events, holidays), childNames: kids };
  }
  function monthCounts(ym, pack) {
    const r = monthRange(ym);
    const days = [];
    for (let d = 1; d <= r.last; d++) days.push(dayCount(`${r.y}-${pad(r.m)}-${pad(d)}`, pack));
    return days;
  }
  function cellHtml(info, inMonth) {
    if (!inMonth) return '<td class="mc-out"></td>';
    const n = +String(info.day).slice(8);
    if (info.closed) return `<td class="mc-closed"><b>${n}</b></td>`;
    const kids = info.children ? `<div class="mc-k">子ども ${info.children}</div>` : '';
    return `<td class="mc-open"><b>${n}</b>${kids}<div class="mc-a">おとな ${info.adults}</div></td>`;
  }
  function monthHtml(ym, pack, opt) {
    const o = opt || {};
    const r = monthRange(ym);
    const by = {};
    monthCounts(ym, pack).forEach(x => { by[x.day] = x; });
    const first = r.from;
    const lead = dowMon0(first);
    const gridStart = addDays(first, -lead);
    let rows = '<tr>' + [...'月火水木金土日'].map(x => `<th>${x}</th>`).join('') + '</tr>';
    for (let i = 0; i < 42; i++) {
      const day = addDays(gridStart, i);
      if (i % 7 === 0) {
        if (i && String(day).slice(0, 7) > ym && dowMon0(day) === 0) break;
        rows += '<tr>';
      }
      const inMonth = String(day).slice(0, 7) === ym;
      rows += inMonth ? cellHtml(by[day], true) : '<td class="mc-out"></td>';
      if (i % 7 === 6) rows += '</tr>';
      if (i % 7 === 6 && String(addDays(day, 1)).slice(0, 7) > ym) break;
    }
    const miss = o.missing ? `<p class="mc-miss">予定かシフトを一部読めません。読めた分だけで出しています。</p>` : '';
    return `<div class="mc">${mcCss()}
      <div class="mc-nav noprint">
        <button type="button" onclick="leoMealCountShift(-1)" aria-label="前の月">◀</button>
        <b>${r.y}年${r.m}月</b>
        <button type="button" onclick="leoMealCountShift(1)" aria-label="次の月">▶</button>
        <button type="button" class="mc-today" onclick="leoMealCountThis()">今月</button>
        <button type="button" class="mc-print" onclick="print()">印刷</button>
      </div>
      <h3 class="mc-h">食事人数　${r.y}年${r.m}月</h3>
      ${miss}
      <table class="mc-t">${rows}</table>
    </div>`;
  }
  function mcCss() {
    return `<style>
.mc{max-width:100%;overflow-x:hidden}
.mc-nav{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:8px 0}
.mc-nav button{width:auto!important;display:inline-block!important;padding:6px 10px!important;margin:0!important;min-height:40px;font-size:15px}
.mc-nav b{font-size:16px;margin:0 4px}
.mc-h{margin:4px 0 8px;font-size:18px;color:#e8833a}
.mc-miss{font-size:12px;line-height:1.5;color:#555;margin:6px 0}
.mc-miss{color:#a3281a}
table.mc-t{width:100%;max-width:100%;table-layout:fixed;border-collapse:collapse;background:#fff;font-size:12px}
table.mc-t th,table.mc-t td{border:1px solid #ccc;padding:3px 2px;text-align:center;vertical-align:top;word-break:keep-all}
table.mc-t th{background:#f4ecd9;font-weight:700;font-size:12px}
table.mc-t td b{display:block;text-align:right;font-size:12px;font-weight:700;padding-right:2px}
table.mc-t td.mc-out{background:#f7f7f7;border-color:#eee}
table.mc-t td.mc-closed{background:#fafafa;color:#888}
.mc-k,.mc-a{font-size:11px;line-height:1.3;text-align:left;padding-left:1px;white-space:nowrap}
.mc-k,.mc-a{color:#333}
@media (max-width:640px){
  table.mc-t{font-size:11px}
  table.mc-t th,table.mc-t td{padding:2px 1px}
  table.mc-t td b{font-size:11px}
  .mc-k,.mc-a{font-size:10px}
}
@media (max-width:540px){
  .mc-k,.mc-a{font-size:9px;letter-spacing:-0.03em}
}
@media print{
  .noprint,.back,header{display:none!important}
  .mc-h{color:#000}
  table.mc-t{font-size:12px}
}
</style>`;
  }

  function demoPack(ym) {
    if (ym !== '2027-01') return { events: [], shift: { staff: [], base: [], days: [], closed: [] } };
    const ev = [];
    const use = (day, child, start, end, extra) => ev.push(Object.assign({ day, kind: '利用', child, start_time: start, end_time: end, title: child, source: 'portal' }, extra || {}));
    const off = (day, child) => ev.push({ day, kind: '休み', child, title: child + '　休み', source: 'kata' });
    ev.push({ day: '2027-01-01', kind: '休所', title: '年末年始のお休み', source: 'portal' });
    ev.push({ day: '2027-01-02', kind: '休所', title: '年末年始のお休み', source: 'portal' });
    ev.push({ day: '2027-01-03', kind: '休所', title: '年末年始のお休み', source: 'portal' });
    use('2027-01-04', '児童A', '11:00', '14:00');
    use('2027-01-04', '児童B', '15:00', '17:00');
    use('2027-01-04', '児童C', '', '', { title: CAL_DEL, note: CAL_DEL });
    off('2027-01-04', '児童C');
    use('2027-01-05', '児童B', '15:30', '17:00');
    use('2027-01-06', '児童D', '10:30', '14:00');
    use('2027-01-07', '児童E', '11:00', '14:00');
    use('2027-01-08', '児童A', '10:30', '14:30');
    use('2027-01-08', '児童E', '11:30', '15:30');
    use('2027-01-08', '児童F（おにぎり持参）', '11:30', '15:30', { note: '⚠ 保護者の備考：お弁当（おにぎり）を持たせます' });
    use('2027-01-08', '児童G', '11:50', '15:30');
    use('2027-01-08', '児童H', '15:40', '17:00');
    use('2027-01-12', '児童B', '15:30', '17:00');
    use('2027-01-13', '児童D', '10:30', '15:30');
    use('2027-01-14', '児童E', '14:35', '17:00');
    use('2027-01-15', '児童A', '10:30', '14:30');
    use('2027-01-18', '児童A', '10:30', '14:30');
    use('2027-01-18', '児童D', '10:30', '14:30');
    use('2027-01-19', '児童D', '10:30', '14:30');
    use('2027-01-20', '児童D', '10:30', '14:00');
    use('2027-01-21', '児童E', '14:35', '17:00');
    use('2027-01-22', '児童A', '10:30', '14:30');
    use('2027-01-25', '児童A', '10:30', '14:30');
    use('2027-01-25', '児童D', '10:30', '14:30');
    use('2027-01-26', '児童B', '15:30', '17:00');
    use('2027-01-27', '児童D', '10:30', '14:00');
    use('2027-01-28', '児童E', '14:35', '17:00');
    use('2027-01-29', '児童A', '10:30', '14:30');
    const staff = [
      { user_id: 'fumi', name: '中村　文' },
      { user_id: 'kato', name: '加藤　幸弘' },
      { user_id: 'nao', name: '安藤　尚子' },
      { user_id: 'sachi', name: '横田　祥' },
    ];
    const base = [
      { user_id: 'fumi', dow: 1, start: '14:00', end: '17:00' },
      { user_id: 'fumi', dow: 2, start: '14:30', end: '17:00' },
      { user_id: 'fumi', dow: 4, start: '14:30', end: '17:00' },
      { user_id: 'fumi', dow: 5, start: '14:00', end: '17:00' },
      { user_id: 'kato', dow: 5, start: '15:00', end: '17:00' },
      { user_id: 'nao', dow: 1, start: '10:30', end: '14:30' },
      { user_id: 'nao', dow: 5, start: '10:30', end: '14:30' },
      { user_id: 'sachi', dow: 1, start: '10:00', end: '12:00' },
      { user_id: 'sachi', dow: 3, start: '10:30', end: '13:30', note: 'from:2026-11-16' },
    ];
    const days = [
      { day: '2027-01-04', user_id: 'nao', kind: '時間変更', start: '11:00', end: '14:00' },
      { day: '2027-01-05', user_id: 'fumi', kind: '時間変更', start: '14:00', end: '17:00' },
      { day: '2027-01-07', user_id: 'fumi', kind: '時間変更', start: '11:00', end: '14:00' },
      { day: '2027-01-08', user_id: 'fumi', kind: '時間変更', start: '12:00', end: '16:00' },
      { day: '2027-01-12', user_id: 'fumi', kind: '時間変更', start: '15:30', end: '17:00' },
      { day: '2027-01-14', user_id: 'fumi', kind: '時間変更', start: '14:00', end: '17:00' },
      { day: '2027-01-21', user_id: 'fumi', kind: '時間変更', start: '14:00', end: '17:00' },
      { day: '2027-01-26', user_id: 'fumi', kind: '時間変更', start: '15:30', end: '17:00' },
      { day: '2027-01-28', user_id: 'fumi', kind: '時間変更', start: '14:00', end: '17:00' },
    ];
    return { events: ev, shift: { staff, base, days, closed: ['2027-01-01', '2027-01-02', '2027-01-03'] } };
  }

  let MC_MONTH = '';
  function thisMonth() {
    if (typeof today === 'function') return String(today()).slice(0, 7);
    try { return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' }).slice(0, 7); }
    catch (e) { return '2027-01'; }
  }
  function wantedMonth() {
    try {
      const q = new URLSearchParams(location.search).get('month');
      if (/^\d{4}-\d{2}$/.test(q || '')) return q;
    } catch (e) { }
    if (typeof DEMO !== 'undefined' && DEMO) return '2027-01';
    return thisMonth();
  }
  async function loadPack(ym) {
    const r = monthRange(ym);
    if (typeof DEMO !== 'undefined' && DEMO) return demoPack(ym);
    let events = [], shift = null, missing = false;
    try {
      events = await sb(`leo_events?day=gte.${r.from}&day=lte.${r.to}&order=day,start_time.nullsfirst,id`);
    } catch (e) { events = []; missing = true; }
    try {
      const LEFT = typeof loadLeftIndex === 'function' ? await loadLeftIndex() : {};
      events = typeof filterEventsByLeft === 'function' ? filterEventsByLeft(events || [], LEFT) : (events || []);
    } catch (e) { events = events || []; }
    try {
      shift = typeof shiftLoad === 'function' ? await shiftLoad(r.from, r.to) : null;
      if (!shift) missing = true;
    } catch (e) { shift = null; missing = true; }
    return { events: events || [], shift: shift || { staff: [], base: [], days: [], closed: [] }, missing };
  }

  const api = {
    LEO_MEAL_LUNCH_START: LUNCH_START,
    LEO_MEAL_LUNCH_END: LUNCH_END,
    leoMealMin: minOf,
    leoMealOverlapsLunch: overlapsLunch,
    leoMealBringsOwnLunch: bringsOwnLunch,
    leoMealClosedDay: isClosedDay,
    leoMealLunchChildren: lunchChildren,
    leoMealAdultCount: adultCount,
    leoMealDayCount: dayCount,
    leoMealMonthCounts: monthCounts,
    leoMealMonthHtml: monthHtml,
    leoMealCountDemoPack: demoPack,
    leoMealCountMonthRange: monthRange,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  Object.assign(g, api);

  if (typeof document === 'undefined' || typeof LEO_VIEWS === 'undefined') return;

  function leoMealCountIsYuka() {
    const me = String(typeof MY_FULL_NAME !== 'undefined' ? MY_FULL_NAME : '').replace(/[\s　]/g, '');
    return me === '中村友香';
  }
  function leoMealCountOnHome() {
    return !!(document.getElementById('leo_home_mealcount') && /^#leo\/?$/.test(String(location.hash || '#leo')));
  }
  async function leoHomeMealCount() {
    const el = document.getElementById('leo_home_mealcount');
    if (!el) return;
    if (!leoMealCountIsYuka()) { el.innerHTML = ''; return; }
    if (!MC_MONTH) MC_MONTH = wantedMonth();
    try {
      const pack = await loadPack(MC_MONTH);
      el.innerHTML = monthHtml(MC_MONTH, pack, { missing: !!pack.missing });
    } catch (e) {
      el.innerHTML = '<p class="mc-miss">食事人数を読めませんでした。</p>';
    }
  }
  g.leoMealCountIsYuka = leoMealCountIsYuka;
  g.leoHomeMealCount = leoHomeMealCount;
  if (typeof leoViewsLive === 'function') {
    const prevLive = leoViewsLive;
    leoViewsLive = function () {
      prevLive();
      let hash = '';
      try { hash = decodeURIComponent(location.hash || ''); } catch (e) { hash = location.hash || ''; }
      if (hash === '#leo' || hash === '#leo/') leoHomeMealCount();
    };
  }
  g.leoMealCountShift = delta => {
    MC_MONTH = shiftMonth(MC_MONTH || wantedMonth(), delta);
    if (leoMealCountOnHome()) return leoHomeMealCount();
    if (typeof renderLeoView === 'function') renderLeoView('mealcount');
  };
  g.leoMealCountThis = () => {
    MC_MONTH = thisMonth();
    if (leoMealCountOnHome()) return leoHomeMealCount();
    if (typeof renderLeoView === 'function') renderLeoView('mealcount');
  };
  LEO_VIEWS.mealcount = async function () {
    if (!leoMealCountIsYuka()) return '<p>この画面は中村友香だけが見られます。</p>';
    if (!MC_MONTH) MC_MONTH = wantedMonth();
    const pack = await loadPack(MC_MONTH);
    return monthHtml(MC_MONTH, pack, { missing: !!pack.missing });
  };
})(typeof window !== 'undefined' ? window : globalThis);
