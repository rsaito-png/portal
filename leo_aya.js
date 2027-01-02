// あや先生の時間の貯金。見るのは中村友香と中村文。直すのは中村友香だけ。見本の数字はシートのまま。ドライブは触らない。
// 見本では端末の中だけに残す。データベースは変えない。
(function (g) {
  const KEY = 'leo_aya_bank_v1';
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const meName = () => String(typeof MY_FULL_NAME !== 'undefined' ? MY_FULL_NAME : '').replace(/[\s　]/g, '');
  const isYuka = () => meName() === '中村友香';
  const isAya = () => meName() === '中村文';
  const canView = () => isYuka() || isAya();

  // シート「あや先生」の見本。時間の文言は変えない。消化のまとまりはシートの見た目どおり。
  const SEED = {
    rows: [
    { date: '6月25日', time: '30分', digest: '' },
    { date: '7月2日', time: '30分', digest: '7月15日\n2時間30分', span: 3 },
    { date: '7月7日', time: '1時間30分', digest: '', skip: true },
    { date: '7月9日', time: '30分', digest: '', skip: true },
    { date: '7月15日', time: '30分', digest: '7月27日' },
    { date: '9月8日', time: '1時間30分', digest: '7月29日\n8月3日\n8月5日\n8月10日' },
    { date: '9月15日', time: '1時間30分', digest: '8月21日\n8月24日' },
    { date: '9月17日', time: '30分', digest: '10月28日' },
    { date: '9月24日', time: '30分', digest: '12月18日　★合計1時間' },
    { date: '9月29日', time: '1時間30分', digest: '12月23日' },
    { date: '10月6日', time: '1時間30分', digest: '' },
    { date: '10月8日', time: '30分', digest: '12月18日　★' },
    { date: '10月13日', time: '1時間30分', digest: '' },
    { date: '10月15日', time: '30分', digest: '12月25日　◆合計1時間' },
    { date: '10月20日', time: '1時間30分', digest: '' },
    { date: '10月22日', time: '30分', digest: '12月25日　◆' },
    { date: '10月27日', time: '1時間30分', digest: '' },
    { date: '10月29日', time: '30分', digest: '12月17日', span: 3 },
    { date: '11月5日', time: '30分', digest: '', skip: true },
    { date: '11月10日', time: '30分', digest: '', skip: true },
    { date: '11月12日', time: '30分', digest: '1月8日' },
    { date: '11月17日', time: '30分', digest: '' },
    { date: '11月19日', time: '30分', digest: '' },
    { date: '11月24日', time: '30分', digest: '' },
    { date: '11月26日', time: '30分', digest: '' },
    { date: '12月1日', time: '1時間30分', digest: '' },
    { date: '1月12日', time: '1時間30分', digest: '' },
    { date: '1月19日', time: '30分', digest: '' },
    { date: '1月26日', time: '1時間30分', digest: '' },
    ],
    side: [{ date: '9月2日', time: '1時間' }],
    obon: 'お盆休み　6時間（木・金）',
  };

  function minsOf(label) {
    const s = String(label || '').replace(/\d+月\d+日/g, ' ');
    let n = 0;
    const h = s.match(/(\d+)\s*時間/);
    const m = s.match(/(\d+)\s*分/);
    if (h) n += (+h[1]) * 60;
    if (m) n += +m[1];
    if (!h && !m && /^\d+$/.test(s.trim())) n = +s.trim();
    return n;
  }
  function labelOf(mins) {
    const n = Math.max(0, mins | 0);
    const h = Math.floor(n / 60), m = n % 60;
    if (h && m) return h + '時間' + m + '分';
    if (h) return h + '時間';
    return m + '分';
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const v = JSON.parse(raw);
        if (v && Array.isArray(v.rows)) return v;
      }
    } catch (e) { }
    return JSON.parse(JSON.stringify(SEED));
  }
  function save(data) {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { }
  }
  function savedMins(data) {
    return (data.rows || []).reduce((s, r) => s + minsOf(r.time), 0);
  }
  // 表に時間まで書いてある消化だけ足す。書いていない消化日は足さない。見本の数字は変えない。
  function usedMins(data) {
    let n = 0;
    const seen = new Set();
    (data.rows || []).forEach(r => {
      const t = String(r.digest || '');
      if (!t || seen.has(t)) return;
      seen.add(t);
      if (/時間|分/.test(t) && /合計|2時間/.test(t)) n += minsOf(t);
    });
    n += minsOf(data.obon || '');
    (data.side || []).forEach(r => { n += minsOf(r.time); });
    return n;
  }
  function css() {
    return `<style>
.aya{max-width:100%;overflow-x:hidden}
.aya-top{display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:flex-start;margin:6px 0 8px}
.aya-h{font-size:15px;font-weight:700;margin:0}
.aya-base{font-size:13px;margin:0}
.aya-sum{font-size:13px;margin:0 0 8px;line-height:1.5}
.aya table{width:100%;max-width:100%;border-collapse:collapse;background:#fff;font-size:12px;table-layout:fixed}
.aya th,.aya td{border:1px solid #bbb;padding:3px 4px;vertical-align:top;word-break:break-all}
.aya th{background:#f4ecd9}
.aya td input,.aya td textarea{width:100%;box-sizing:border-box;font-size:12px;margin:0;padding:3px;border:1px solid #ccc;border-radius:4px}
.aya-side{margin-top:10px}
.aya-act{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.aya-act button{width:auto!important;display:inline-block!important;padding:6px 10px!important;margin:0!important;min-height:36px;font-size:14px}
.aya-note{font-size:12px;color:#555;margin:6px 0}
@media (max-width:640px){.aya table{font-size:11px}.aya-h{font-size:14px}}
</style>`;
  }
  function tableHtml(data, edit) {
    const rows = data.rows || [];
    const body = rows.map((r, i) => {
      if (edit) {
        return `<tr>
          <td><input data-i="${i}" data-f="date" value="${esc(r.date)}"></td>
          <td><input data-i="${i}" data-f="time" value="${esc(r.time)}"></td>
          <td><textarea data-i="${i}" data-f="digest" rows="2">${esc(r.digest || '')}</textarea></td>
          <td><button type="button" class="back" onclick="leoAyaDel(${i})">消す</button></td>
        </tr>`;
      }
      if (r.skip) {
        return `<tr><td>${esc(r.date)}</td><td>${esc(r.time)}</td></tr>`;
      }
      const span = r.span > 1 ? ` rowspan="${r.span}"` : '';
      const dig = esc(r.digest || '').replace(/\n/g, '<br>');
      return `<tr><td>${esc(r.date)}</td><td>${esc(r.time)}</td><td${span}>${dig}</td></tr>`;
    }).join('');
    const editHead = edit ? '<th></th>' : '';
    return `<table class="aya-main"><thead><tr><th>日にち</th><th>時間</th><th>消化</th>${editHead}</tr></thead><tbody>${body}</tbody></table>`;
  }
  function sideHtml(data, edit) {
    const rows = (data.side || []).map((r, i) => edit
      ? `<tr><td><input data-s="${i}" data-f="date" value="${esc(r.date)}"></td><td><input data-s="${i}" data-f="time" value="${esc(r.time)}"></td></tr>`
      : `<tr><td>${esc(r.date)}</td><td>${esc(r.time)}</td></tr>`).join('');
    return `<div class="aya-side">
      <p class="aya-base">（週12時間）</p>
      <p class="aya-base">${esc(data.obon || '')}</p>
      <table><thead><tr><th>消化日</th><th>時間</th></tr></thead><tbody>${rows}</tbody></table>
    </div>`;
  }
  function pageHtml(data, edit) {
    const canEdit = isYuka();
    edit = !!(edit && canEdit);
    const saved = savedMins(data);
    const used = usedMins(data);
    const left = saved - used;
    return `<div class="aya">${css()}
      <div class="aya-top">
        <p class="aya-h">あや先生　3時間✕週4日＝週12時間</p>
        <p class="aya-base">基本が14時〜17時</p>
      </div>
      <p class="aya-sum">貯めた時間 ${esc(labelOf(saved))}　使った時間 ${esc(labelOf(used))}　残り ${esc(labelOf(left))}</p>
      <p class="aya-note">使った時間は、表に時間まで書いてある消化と、お盆休み、右の消化日だけです。時間の書いていない消化日は足していません。</p>
      ${canEdit ? `<div class="aya-act noprint">
        <button type="button" onclick="leoAyaEdit(${edit ? 'false' : 'true'})">${edit ? '見る' : '直す'}</button>
        ${edit ? '<button type="button" onclick="leoAyaAdd()">日を足す</button><button type="button" onclick="leoAyaSave()">この内容を残す</button>' : ''}
      </div>` : '<p class="aya-note">見るだけです。</p>'}
      ${tableHtml(data, edit)}
      ${sideHtml(data, edit)}
    </div>`;
  }

  let DATA = null;
  let EDIT = false;
  function current() {
    if (!DATA) DATA = load();
    return DATA;
  }
  g.leoAyaEdit = on => { if (!isYuka()) return; EDIT = !!on; if (typeof renderLeoView === 'function') renderLeoView('aya'); };
  g.leoAyaAdd = () => {
    if (!isYuka()) return;
    current().rows.push({ date: '', time: '', digest: '' });
    EDIT = true;
    if (typeof renderLeoView === 'function') renderLeoView('aya');
  };
  g.leoAyaDel = i => {
    if (!isYuka()) return;
    current().rows.splice(i, 1);
    if (typeof renderLeoView === 'function') renderLeoView('aya');
  };
  g.leoAyaSave = () => {
    if (!isYuka()) return;
    const data = current();
    document.querySelectorAll('.aya-main [data-i]').forEach(el => {
      const r = data.rows[+el.dataset.i];
      if (!r) return;
      r[el.dataset.f] = el.value;
      delete r.skip;
      delete r.span;
    });
    document.querySelectorAll('.aya-side [data-s]').forEach(el => {
      const r = data.side[+el.dataset.s];
      if (r) r[el.dataset.f] = el.value;
    });
    save(data);
    EDIT = false;
    if (typeof renderLeoView === 'function') renderLeoView('aya');
  };
  g.leoAyaSeed = SEED;
  g.leoAyaMins = minsOf;
  g.leoAyaLabel = labelOf;

  if (typeof document === 'undefined' || typeof LEO_VIEWS === 'undefined') return;
  LEO_VIEWS.aya = async function () {
    if (!canView()) return '<p>この画面は中村友香と中村文だけが見られます。</p>';
    if (!isYuka()) EDIT = false;
    return pageHtml(current(), EDIT);
  };
})(typeof window !== 'undefined' ? window : globalThis);
