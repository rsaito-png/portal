// あや先生の時間。見るのは中村友香と中村文。直すのは中村友香だけ。
// 2026年12月まではドライブの数字をそのまま出す。2027年1月から、開始と終わりがある日を基本3時間との差で出す。
// 前年の残りは7時間30分。ドライブは変えない。データベースは変えない。
(function (g) {
  const KEY = 'leo_aya_bank_v2';
  const BASE = 180;
  const SHIFT_FROM = '2026-11-01';
  const AUTO_FROM = '2027-01-01';
  const CARRY = 450;
  const FROM = '2026-06-01';
  const TO = '2027-01-31';
  const AYA = '中村文';
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nk = s => String(s || '').normalize('NFKC').replace(/[\s　]/g, '');
  const meName = () => String(typeof MY_FULL_NAME !== 'undefined' ? MY_FULL_NAME : '').replace(/[\s　]/g, '');
  const isYuka = () => meName() === '中村友香';
  const isAya = () => meName() === AYA;
  const canView = () => isYuka() || isAya();
  const pad = n => String(n).padStart(2, '0');

  // ドライブ「あや先生」の数字。形は使わず、日付と時間の照合に使う。
  const SHEET_SAVED = {
    '2026-06-25': 30, '2026-07-02': 30, '2026-07-07': 90, '2026-07-09': 30, '2026-07-15': 30,
    '2026-09-08': 90, '2026-09-15': 90, '2026-09-17': 30, '2026-09-24': 30, '2026-09-29': 90,
    '2026-10-06': 90, '2026-10-08': 30, '2026-10-13': 90, '2026-10-15': 30, '2026-10-20': 90,
    '2026-10-22': 30, '2026-10-27': 90, '2026-10-29': 30,
    '2026-11-05': 30, '2026-11-10': 30, '2026-11-12': 30, '2026-11-17': 30, '2026-11-19': 30,
    '2026-11-24': 30, '2026-11-26': 30, '2026-12-01': 90,
    '2027-01-12': 90, '2027-01-19': 30, '2027-01-26': 90,
  };
  const SHEET_USED = {
    '2026-07-15': 150, '2026-07-27': null, '2026-07-29': null,
    '2026-08-03': null, '2026-08-05': null, '2026-08-10': null, '2026-08-21': null, '2026-08-24': null,
    '2026-09-02': 60, '2026-10-28': null,
    '2026-12-17': null, '2026-12-18': 60, '2026-12-23': null, '2026-12-25': 60,
    '2027-01-08': null,
  };
  const SHEET_OBON = 360;

  const DEMO_WORK = {
    base: [
      { dow: 1, start: '14:00', end: '17:00' },
      { dow: 2, start: '14:30', end: '17:00' },
      { dow: 4, start: '14:30', end: '17:00' },
      { dow: 5, start: '14:00', end: '17:00' },
    ],
    days: [
      { day: '2026-11-13', kind: '休み' },
      { day: '2026-11-17', kind: '時間変更', start: '14:30', end: '17:00' },
      { day: '2026-11-24', kind: '時間変更', start: '14:30', end: '17:00' },
      { day: '2026-12-01', kind: '時間変更', start: '15:30', end: '17:00' },
      { day: '2026-12-03', kind: '時間変更', start: '14:00', end: '17:00' },
      { day: '2026-12-10', kind: '時間変更', start: '14:00', end: '17:00' },
      { day: '2026-12-17', kind: '時間変更', start: '13:00', end: '17:00' },
      { day: '2026-12-18', kind: '時間変更', start: '13:00', end: '17:00' },
      { day: '2026-12-23', kind: '時間変更', start: '12:00', end: '15:00' },
      { day: '2026-12-24', kind: '時間変更', start: '11:00', end: '14:00' },
      { day: '2026-12-25', kind: '時間変更', start: '11:00', end: '15:00' },
      { day: '2026-12-28', kind: '時間変更', start: '11:00', end: '13:00' },
      { day: '2026-12-29', kind: '時間変更', start: '11:00', end: '14:00' },
      { day: '2026-12-30', kind: '休み' },
      { day: '2026-12-31', kind: '休み' },
      { day: '2027-01-01', kind: '休み' },
      { day: '2027-01-02', kind: '休み' },
      { day: '2027-01-03', kind: '休み' },
      { day: '2027-01-05', kind: '時間変更', start: '14:00', end: '17:00' },
      { day: '2027-01-07', kind: '時間変更', start: '11:00', end: '14:00' },
      { day: '2027-01-08', kind: '時間変更', start: '12:00', end: '16:00' },
      { day: '2027-01-12', kind: '時間変更', start: '15:30', end: '17:00' },
      { day: '2027-01-14', kind: '時間変更', start: '14:00', end: '17:00' },
      { day: '2027-01-21', kind: '時間変更', start: '14:00', end: '17:00' },
      { day: '2027-01-26', kind: '時間変更', start: '15:30', end: '17:00' },
      { day: '2027-01-28', kind: '時間変更', start: '14:00', end: '17:00' },
    ],
    cal: [
      { day: '2026-10-01', kind: '勤務', start: '14:00', end: '17:00' },
      { day: '2026-10-02', kind: '不在' },
      { day: '2026-10-05', kind: '勤務', start: '14:00', end: '17:00' },
      { day: '2026-10-06', kind: '勤務', start: '15:30', end: '17:00' },
      { day: '2026-10-08', kind: '勤務', start: '14:30', end: '17:00' },
      { day: '2026-10-09', kind: '勤務', start: '14:00', end: '17:00' },
      { day: '2026-10-13', kind: '勤務', start: '15:30', end: '17:00' },
      { day: '2026-10-15', kind: '勤務', start: '14:30', end: '17:00' },
      { day: '2026-10-16', kind: '勤務', start: '14:00', end: '17:00' },
      { day: '2026-10-19', kind: '勤務', start: '14:00', end: '17:00' },
      { day: '2026-10-20', kind: '勤務', start: '15:30', end: '17:00' },
      { day: '2026-10-22', kind: '勤務', start: '14:30', end: '17:00' },
      { day: '2026-10-23', kind: '勤務', start: '14:00', end: '17:00' },
      { day: '2026-10-26', kind: '勤務', start: '14:00', end: '17:00' },
      { day: '2026-10-27', kind: '勤務', start: '15:30', end: '17:00' },
      { day: '2026-10-29', kind: '勤務', start: '14:30', end: '17:00' },
      { day: '2026-10-30', kind: '勤務', start: '14:00', end: '17:00' },
    ],
    closed: [],
  };

  function minsOf(label) {
    const s = String(label || '').normalize('NFKC').replace(/\d+月\d+日/g, ' ');
    let n = 0;
    const h = s.match(/(\d+)\s*時間/);
    const m = s.match(/(\d+)\s*分/);
    if (h) n += (+h[1]) * 60;
    if (m) n += +m[1];
    if (!h && !m && /^-?\d+$/.test(s.trim())) n = +s.trim();
    return n;
  }
  function labelOf(mins) {
    if (mins == null || mins === '') return '';
    const n = mins | 0;
    const sign = n < 0 ? '−' : '';
    const a = Math.abs(n);
    const h = Math.floor(a / 60), m = a % 60;
    if (h && m) return sign + h + '時間' + m + '分';
    if (h) return sign + h + '時間';
    return sign + m + '分';
  }
  function ymdParts(day) {
    const p = String(day || '').slice(0, 10).split('-').map(Number);
    if (p.length < 3 || !p[0] || !p[1] || !p[2]) return null;
    return p;
  }
  function addDays(day, n) {
    const p = ymdParts(day);
    if (!p) return '';
    return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10);
  }
  function dowSun0(day) {
    const p = ymdParts(day);
    if (!p) return -1;
    return new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
  }
  function dateLabel(day) {
    const p = ymdParts(day);
    if (!p) return String(day || '');
    return p[1] + '月' + p[2] + '日';
  }
  function minOf(t) {
    const m = String(t || '').normalize('NFKC').trim().match(/^(\d{1,2}):(\d{2})/);
    if (!m) return null;
    const h = +m[1], mi = +m[2];
    if (h > 23 || mi > 59) return null;
    return h * 60 + mi;
  }
  function holidays() {
    if (typeof JP_HOLIDAYS !== 'undefined' && JP_HOLIDAYS) return JP_HOLIDAYS;
    if (g.JP_HOLIDAYS) return g.JP_HOLIDAYS;
    return new Set();
  }
  function isHol(day) {
    const H = holidays();
    return !!(H && typeof H.has === 'function' && H.has(day));
  }
  function titleStart(title) {
    const s = String(title || '').normalize('NFKC');
    const m = s.match(/(\d{1,2}):(\d{2})/);
    if (!m) return '';
    return pad(m[1]) + ':' + m[2];
  }
  function slotMins(slots) {
    let n = 0;
    let ok = false;
    (slots || []).forEach(s => {
      const a = minOf(s && s.start), b = minOf(s && s.end);
      if (a == null || b == null || b <= a) return;
      n += b - a;
      ok = true;
    });
    return ok ? n : null;
  }
  function baseSlots(work, day) {
    const dow = dowSun0(day);
    return (work.base || []).filter(b => +b.dow === dow && minOf(b.start) != null && minOf(b.end) != null);
  }
  function dayRows(work, day) {
    return (work.days || []).filter(x => String(x.day).slice(0, 10) === day);
  }
  function calRows(work, day) {
    return (work.cal || []).filter(x => String(x.day).slice(0, 10) === day);
  }
  // その日の勤務分。開始と終わりが揃わない日は null。休みは 0。
  function workedMins(work, day) {
    if (day < FROM || day > TO) return null;
    const closed = (work.closed || []).some(d => String(d).slice(0, 10) === day);
    const rows = dayRows(work, day);
    const off = rows.find(x => x.kind === '休み');
    const chg = rows.find(x => x.kind === '時間変更');
    const adds = rows.filter(x => x.kind === '追加');
    if (day >= SHIFT_FROM) {
      if (off) return 0;
      if ((isHol(day) || closed) && !chg && !adds.length) return 0;
      let slots = [];
      if (chg && minOf(chg.start) != null && minOf(chg.end) != null) slots.push({ start: chg.start, end: chg.end });
      else if (!chg) slots = baseSlots(work, day).map(b => ({ start: b.start, end: b.end }));
      adds.forEach(a => { if (minOf(a.start) != null && minOf(a.end) != null) slots.push({ start: a.start, end: a.end }); });
      if (chg && !slots.length) return null;
      if (!slots.length) return 0;
      return slotMins(slots);
    }
    const cal = calRows(work, day);
    if (cal.some(x => x.kind === '不在' || x.kind === '休み')) return 0;
    if (isHol(day) || closed) return 0;
    const duty = cal.filter(x => x.kind === '勤務');
    if (!duty.length) return null;
    const slots = duty.map(x => {
      const start = x.start || titleStart(x.title);
      let end = x.end || '';
      if (start && !end) {
        const b = baseSlots(work, day)[0];
        end = (b && b.end) || '17:00';
      }
      return { start, end };
    });
    return slotMins(slots);
  }
  function baseDay(work, day) {
    return baseSlots(work, day).length > 0;
  }
  function autoOf(work, day) {
    const worked = workedMins(work, day);
    if (worked == null) return { auto: false, saved: null, used: null, worked: null };
    if (worked === 0) return { auto: true, saved: 0, used: 0, worked: 0 };
    if (!baseDay(work, day)) return { auto: true, saved: 0, used: worked, worked };
    if (worked < BASE) return { auto: true, saved: BASE - worked, used: 0, worked };
    if (worked > BASE) return { auto: true, saved: 0, used: worked - BASE, worked };
    return { auto: true, saved: 0, used: 0, worked };
  }
  function eachDay(fn) {
    for (let d = FROM; d && d <= TO; d = addDays(d, 1)) fn(d);
  }
  function sheetSaved(day) { return Object.prototype.hasOwnProperty.call(SHEET_SAVED, day) ? SHEET_SAVED[day] : 0; }
  function sheetUsedKnown(day) { return Object.prototype.hasOwnProperty.call(SHEET_USED, day); }
  function sheetUsed(day) { return sheetUsedKnown(day) ? SHEET_USED[day] : 0; }

  function buildRows(work, edits) {
    const over = (edits && edits.days) || {};
    const rows = [];
    eachDay(day => {
      const ss = sheetSaved(day);
      const suKnown = sheetUsedKnown(day);
      const su = sheetUsed(day);
      const o = over[day];
      if (day < AUTO_FROM) {
        if (!(ss > 0 || suKnown)) return;
        rows.push({
          day,
          saved: ss,
          used: suKnown ? su : 0,
          auto: false,
          sheetSaved: ss,
          sheetUsed: su,
          sheetUsedKnown: suKnown,
          diff: false,
          manual: false,
        });
        return;
      }
      const a = autoOf(work, day);
      let saved = a.auto ? a.saved : 0;
      let used = a.auto ? a.used : null;
      if (o) {
        if (o.saved != null && String(o.saved).trim() !== '') saved = minsOf(o.saved);
        if (o.used != null && String(o.used).trim() !== '') used = minsOf(o.used);
      }
      const show = (saved || 0) > 0 || (used || 0) > 0 || !a.auto || !!o;
      if (!show) return;
      if (!a.auto && !o && workedMins(work, day) === 0) return;
      rows.push({
        day,
        saved: saved || 0,
        used: used == null ? null : used,
        auto: a.auto,
        sheetSaved: ss,
        sheetUsed: su,
        sheetUsedKnown: suKnown,
        diff: false,
        manual: !a.auto,
      });
    });
    if (!rows.some(r => r.day === 'obon')) {
      const o = over.obon;
      rows.push({
        day: 'obon',
        saved: 0,
        used: o && o.used != null && o.used !== '' ? minsOf(o.used) : SHEET_OBON,
        auto: false,
        sheetSaved: 0,
        sheetUsed: SHEET_OBON,
        sheetUsedKnown: true,
        diff: false,
        manual: true,
      });
    }
    rows.sort((a, b) => String(a.day === 'obon' ? '2026-08-13' : a.day).localeCompare(String(b.day === 'obon' ? '2026-08-13' : b.day)));
    return rows;
  }
  function yearSum(rows, year) {
    let saved = 0, used = 0, missing = false;
    rows.forEach(r => {
      const y = r.day === 'obon' ? 2026 : +String(r.day).slice(0, 4);
      if (y !== year) return;
      saved += r.saved || 0;
      if (r.used == null) missing = true;
      else used += r.used || 0;
    });
    return { saved, used, missing, left: missing ? null : saved - used };
  }
  function carryOf(rows, edits) {
    const typed = edits && edits.carry != null && String(edits.carry).trim() !== '' ? minsOf(edits.carry) : CARRY;
    return { mins: typed, auto: false, missing: false };
  }
  function leftOf(rows, carry) {
    const y = yearSum(rows, 2027);
    if (carry.mins == null || y.missing) return null;
    return carry.mins + y.saved - y.used;
  }
  // 消化は古い貯めた分から使う。前年の残りが一番古い。
  function fifoOf(rows, carryMins) {
    const lots = [];
    if ((carryMins || 0) > 0) lots.push({ key: 'carry', label: '前年の残り', left: carryMins });
    const byDay = {};
    rows.filter(r => r.day !== 'obon' && String(r.day) >= AUTO_FROM).sort((a, b) => String(a.day).localeCompare(String(b.day))).forEach(r => {
      if ((r.saved || 0) > 0) lots.push({ key: r.day, label: dateLabel(r.day), left: r.saved });
      if ((r.used || 0) > 0) {
        let need = r.used;
        const from = [];
        lots.forEach(lot => {
          if (need <= 0 || lot.left <= 0) return;
          const take = Math.min(lot.left, need);
          lot.left -= take;
          need -= take;
          from.push({ label: lot.label, mins: take });
        });
        byDay[r.day] = { from, short: need };
      }
    });
    return { lots, byDay, left: lots.reduce((s, lot) => s + lot.left, 0) };
  }

  function loadEdits() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const v = JSON.parse(raw);
        if (v && typeof v === 'object') return { days: v.days || {}, carry: v.carry || '' };
      }
    } catch (e) { }
    return { days: {}, carry: '' };
  }
  function saveEdits(edits) {
    try { localStorage.setItem(KEY, JSON.stringify(edits)); } catch (e) { }
  }

  function css() {
    return `<style>
.aya{max-width:100%;overflow-x:hidden}
.aya-h{font-size:15px;font-weight:700;margin:6px 0}
.aya-y{font-size:14px;font-weight:700;margin:10px 0 4px}
.aya table{width:100%;max-width:100%;border-collapse:collapse;background:#fff;font-size:12px;table-layout:fixed}
.aya th,.aya td{border:1px solid #bbb;padding:3px 4px;vertical-align:top;word-break:break-all}
.aya th{background:#f4ecd9}
.aya td input{width:100%;box-sizing:border-box;font-size:12px;margin:0;padding:3px;border:1px solid #ccc;border-radius:4px}
.aya tr.aya-diff td{background:#fff3cd}
.aya tr.aya-manual td{background:#f3f3f3}
.aya-carry{display:flex;gap:8px;align-items:center;margin:8px 0;font-size:14px}
.aya-lots{margin:8px 0;font-size:13px;line-height:1.5}
.aya-carry input{width:8em;font-size:14px;padding:4px}
.aya-sub{display:block;color:#555;font-size:11px}
.aya-act{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.aya-act button{width:auto!important;display:inline-block!important;padding:6px 10px!important;margin:0!important;min-height:36px;font-size:14px}
@media (max-width:640px){.aya table{font-size:11px}.aya-h{font-size:14px}}
</style>`;
  }
  function sheetNote(row, kind) {
    if (!row.diff) return '';
    if (kind === 'saved') {
      const sheet = row.sheetSaved ? labelOf(row.sheetSaved) : 'なし';
      if ((row.saved || 0) === (row.sheetSaved || 0)) return '';
      return `<span class="aya-sub">表 ${esc(sheet)}</span>`;
    }
    if (!row.sheetUsedKnown && !(row.used > 0)) return '';
    const sheet = !row.sheetUsedKnown ? 'なし' : (row.sheetUsed == null ? '時間なし' : labelOf(row.sheetUsed));
    const auto = row.used == null ? '時間なし' : (row.used ? labelOf(row.used) : 'なし');
    if (sheet === auto || (sheet === 'なし' && auto === 'なし')) return '';
    return `<span class="aya-sub">表 ${esc(sheet)}</span>`;
  }
  function cellText(mins) {
    if (mins == null) return '';
    return mins ? labelOf(mins) : '';
  }
  function usedHtml(row, fifo) {
    const text = row.used == null ? '' : cellText(row.used);
    const hit = fifo && fifo.byDay[row.day];
    if (!hit || !hit.from.length) return esc(text);
    const src = hit.from.map(x => esc(x.label) + ' ' + esc(labelOf(x.mins))).join('<br>');
    return `${esc(text)}<span class="aya-sub">${src}</span>`;
  }
  function tableHtml(rows, edit, year, fifo) {
    const body = rows.filter(r => (r.day === 'obon' ? 2026 : +String(r.day).slice(0, 4)) === year).map(r => {
      const cls = r.manual ? 'aya-manual' : '';
      const day = r.day === 'obon' ? 'お盆休み' : dateLabel(r.day);
      const canRow = edit && year === 2027;
      if (canRow) {
        return `<tr class="${cls}" data-day="${esc(r.day)}">
          <td>${esc(day)}</td>
          <td><input data-day="${esc(r.day)}" data-f="saved" value="${esc(cellText(r.saved))}"></td>
          <td><input data-day="${esc(r.day)}" data-f="used" value="${esc(r.used == null ? '' : cellText(r.used))}">${usedHtml({ day: r.day, used: null }, fifo)}</td>
        </tr>`;
      }
      return `<tr class="${cls}"><td>${esc(day)}</td><td>${esc(cellText(r.saved))}</td><td>${usedHtml(r, fifo)}</td></tr>`;
    }).join('');
    return `<table class="aya-main"><thead><tr><th>日にち</th><th>貯めた</th><th>消化</th></tr></thead><tbody>${body}</tbody></table>`;
  }
  function lotsHtml(fifo) {
    const lines = fifo.lots.filter(lot => lot.left > 0).map(lot => `<div>${esc(lot.label)}　${esc(labelOf(lot.left))}</div>`).join('');
    return `<div class="aya-lots">${lines}<div>残り　${esc(labelOf(fifo.left))}</div></div>`;
  }
  function carryHtml(carry, edit) {
    const text = carry.mins == null ? '' : labelOf(carry.mins);
    const input = edit
      ? `<input id="aya_carry" value="${esc(text)}">`
      : `<span>${esc(text)}</span>`;
    return `<div class="aya-carry"><span>前年の残り</span>${input}</div>`;
  }
  function pageHtml(work, edits, edit) {
    const canEdit = isYuka();
    edit = !!(edit && canEdit);
    const rows = buildRows(work, edits);
    const carry = carryOf(rows, edits);
    const fifo = fifoOf(rows, carry.mins);
    return `<div class="aya">${css()}
      <p class="aya-h">あや先生</p>
      ${canEdit ? `<div class="aya-act noprint">
        <button type="button" onclick="leoAyaEdit(${edit ? 'false' : 'true'})">${edit ? '見る' : '直す'}</button>
        ${edit ? '<button type="button" onclick="leoAyaAdd()">日を足す</button><button type="button" onclick="leoAyaSave()">この内容を残す</button>' : ''}
      </div>` : ''}
      <p class="aya-y">2026年</p>
      ${tableHtml(rows, edit, 2026, null)}
      ${carryHtml(carry, edit)}
      <p class="aya-y">2027年</p>
      ${tableHtml(rows, edit, 2027, fifo)}
      ${lotsHtml(fifo)}
    </div>`;
  }

  let WORK = null;
  let EDITS = null;
  let EDIT = false;
  function currentEdits() {
    if (!EDITS) EDITS = loadEdits();
    return EDITS;
  }
  async function loadWork() {
    if (WORK) return WORK;
    if (typeof DEMO !== 'undefined' && DEMO) { WORK = DEMO_WORK; return WORK; }
    const work = { base: [], days: [], cal: [], closed: [] };
    try {
      if (typeof shiftLoad === 'function') {
        let from = FROM;
        while (from <= TO) {
          const end = addDays(from, 27) < TO ? addDays(from, 27) : TO;
          const data = await shiftLoad(from, end);
          const staff = ((data && data.staff) || []).find(s => nk(s.name) === AYA || nk(s.name) === '中村文');
          const uid = staff && staff.user_id;
          if (uid) {
            (data.base || []).filter(b => b.user_id === uid).forEach(b => work.base.push({ dow: b.dow, start: b.start, end: b.end }));
            (data.days || []).filter(b => b.user_id === uid).forEach(b => work.days.push(b));
          }
          (data && data.closed || []).forEach(d => work.closed.push(d));
          from = addDays(end, 1);
        }
      }
    } catch (e) { }
    try {
      if (typeof sb === 'function') {
        const ev = await sb(`leo_events?day=gte.${FROM}&day=lte.${TO}&kind=in.(勤務,不在,休み,休所)&order=day`);
        (ev || []).forEach(e => {
          if (e.kind === '休所') { work.closed.push(e.day); return; }
          if (nk(e.staff) !== AYA && !/あや先生/.test(String(e.title || ''))) return;
          const start = e.start_time ? String(e.start_time).slice(0, 5) : titleStart(e.title);
          const end = e.end_time ? String(e.end_time).slice(0, 5) : '';
          work.cal.push({ day: String(e.day).slice(0, 10), kind: e.kind === '勤務' ? '勤務' : '不在', title: e.title, start, end });
        });
      }
    } catch (e) { }
    if (!work.base.length) work.base = DEMO_WORK.base;
    WORK = work;
    return WORK;
  }

  g.leoAyaEdit = on => { if (!isYuka()) return; EDIT = !!on; if (typeof renderLeoView === 'function') renderLeoView('aya'); };
  function parseDay(text) {
    const s = String(text || '').normalize('NFKC').trim();
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    m = s.match(/^(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日$/);
    if (!m) return '';
    const month = +m[2];
    const year = m[1] ? +m[1] : (month === 1 ? 2027 : 2026);
    return year + '-' + pad(month) + '-' + pad(m[3]);
  }
  g.leoAyaAdd = () => {
    if (!isYuka()) return;
    const day = parseDay(prompt('日にち'));
    if (!day) return;
    currentEdits().days[day] = currentEdits().days[day] || { saved: '', used: '' };
    EDIT = true;
    if (typeof renderLeoView === 'function') renderLeoView('aya');
  };
  g.leoAyaSave = () => {
    if (!isYuka()) return;
    const edits = currentEdits();
    document.querySelectorAll('.aya-main input[data-day]').forEach(el => {
      const day = el.dataset.day;
      if (!edits.days[day]) edits.days[day] = {};
      edits.days[day][el.dataset.f] = el.value;
    });
    const carry = document.getElementById('aya_carry');
    if (carry) edits.carry = carry.value;
    saveEdits(edits);
    EDIT = false;
    if (typeof renderLeoView === 'function') renderLeoView('aya');
  };
  g.leoAyaSeed = { saved: SHEET_SAVED, used: SHEET_USED, obon: SHEET_OBON };
  g.leoAyaMins = minsOf;
  g.leoAyaLabel = labelOf;
  g.leoAyaDemoWork = DEMO_WORK;
  g.leoAyaBuild = (work, edits) => buildRows(work || DEMO_WORK, edits || { days: {}, carry: '' });
  g.leoAyaCarry = (work, edits) => carryOf(buildRows(work || DEMO_WORK, edits || { days: {}, carry: '' }), edits || { days: {}, carry: '' });
  g.leoAyaLeft = (work, edits) => {
    const e = edits || { days: {}, carry: '' };
    const rows = buildRows(work || DEMO_WORK, e);
    return fifoOf(rows, carryOf(rows, e).mins).left;
  };
  g.leoAyaFifo = (work, edits) => {
    const e = edits || { days: {}, carry: '' };
    const rows = buildRows(work || DEMO_WORK, e);
    return fifoOf(rows, carryOf(rows, e).mins);
  };
  g.leoAyaAuto = (work, day) => autoOf(work || DEMO_WORK, day);

  if (typeof document === 'undefined' || typeof LEO_VIEWS === 'undefined') return;
  LEO_VIEWS.aya = async function () {
    if (!canView()) return '<p>この画面は中村友香と中村文だけが見られます。</p>';
    if (!isYuka()) EDIT = false;
    const work = await loadWork();
    return pageHtml(work, currentEdits(), EDIT);
  };
})(typeof window !== 'undefined' ? window : globalThis);
