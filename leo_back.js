// 「← もどる」ボタン（2026-12-08 ゆか先生）
// ポータルの中で別の画面へ飛んだとき、飛んだ先の「← レオへ」などの横に「← もどる」を出す。
// 押すと、来る前の画面（同じ子・同じ月・同じタブ、できればスクロール位置も）に戻る。
// 直接開いたときなど、この画面の中で来る前の画面がないときは出さない。
// しくみ：ブラウザの Navigation API で「新しく進んだ（push）」「もどった・すすんだ（traverse）」「書きかえ（replace）」を見分け、
// 履歴の番号ごとに「来る前の番号」と、画面の状態（選んでいる子・月・タブ）とスクロール位置を sessionStorage に覚える。
(function () {
  if (typeof window === 'undefined' || !window.navigation || typeof navigation.currentEntry === 'undefined') return;
  const KEY = 'leoBackNav.v1';
  const BTN_ID = 'leo_back_btn';

  // 画面ごとの「選んでいる子・月・タブ」など。名前は leo*.js の変数名。
  const SCALARS = ['PERIOD', 'JD_MONTH', 'JD_CHILD', 'JD_TOUCHED', 'JIS_MONTH', 'JIS_CHILD', 'JIS_DAY', 'NK_DAY', 'BILL_MONTH',
    'CHECK_MONTH', 'PLAN_OPEN', 'DIA_DAY', 'LINE_DAY', 'LD_DAY', 'KK_MONTH', 'JI_MONTH', 'JH_MONTH', 'YT_MONTH', 'MASTER_KIND', 'SG_MINE'];
  const OBJECTS = { UI: ['sel', 'adding', 'tab', 'roster'], SG_HUB: ['view', 'who', 'day', 'tab'], CAL: ['mode', 'd'], JF: ['sel'], AF: ['sel'] };

  function getGlobal(name) {
    try { return (0, eval)('typeof ' + name + ' !== "undefined" ? ' + name + ' : undefined'); } catch (e) { return undefined; }
  }
  function setGlobal(name, v) {
    try {
      const cur = getGlobal(name);
      if (cur === undefined && v === undefined) return;
      if (typeof cur === 'object' && cur !== null) return;
      (0, eval)(name + ' = v');
    } catch (e) {}
  }
  function snapshotState() {
    const out = { s: {}, o: {} };
    SCALARS.forEach(n => { const v = getGlobal(n); if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) out.s[n] = v; });
    Object.keys(OBJECTS).forEach(n => {
      const o = getGlobal(n);
      if (!o || typeof o !== 'object') return;
      const part = {};
      OBJECTS[n].forEach(k => { const v = o[k]; if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) part[k] = v; });
      out.o[n] = part;
    });
    // 開いている「くわしく見る」など
    try {
      const ds = [...document.querySelectorAll('#view details')];
      out.d = ds.map((d, i) => d.open ? i : -1).filter(i => i >= 0);
    } catch (e) {}
    return out;
  }
  function restoreState(st) {
    if (!st) return;
    Object.keys(st.s || {}).forEach(n => setGlobal(n, st.s[n]));
    Object.keys(st.o || {}).forEach(n => {
      const o = getGlobal(n);
      if (!o || typeof o !== 'object') return;
      Object.keys(st.o[n]).forEach(k => { o[k] = st.o[n][k]; });
    });
  }
  function restoreDetails(st) {
    if (!st || !Array.isArray(st.d)) return;
    const ds = [...document.querySelectorAll('#view details')];
    st.d.forEach(i => { if (ds[i]) ds[i].open = true; });
  }

  // ===== 記録 =====
  function load() {
    try { const o = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (o && o.e) return o; } catch (e) {}
    return { e: {} };
  }
  function save(db) { try { sessionStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }
  const curIdx = () => { try { return navigation.currentEntry ? navigation.currentEntry.index : -1; } catch (e) { return -1; } };
  const hashNow = () => String(location.hash || '');
  // 画面の種類（?の前）。同じ画面の中の書きかえかどうかの判断に使う
  const screenOf = h => { let s = String(h || '').replace(/^#/, ''); try { s = decodeURIComponent(s); } catch (e) {} return s.split('?')[0]; };

  let db = load();
  function entry(i) { return db.e[String(i)]; }
  function ensure(i) { const k = String(i); if (!db.e[k]) db.e[k] = { cameFrom: null }; return db.e[k]; }

  function saveLeaving(i) {
    if (i < 0) return;
    const e = ensure(i);
    e.state = snapshotState();
    e.y = window.scrollY || 0;
    e.hash = hashNow();
  }

  // 読み込み直後：この番号の記録がなければ、直接開いた（来る前の画面なし）
  (function init() {
    const i = curIdx();
    if (i < 0) return;
    // 履歴が前にある（別のページから来た）ときは、それはポータルの中ではないので数えない
    ensure(i);
    save(db);
  })();

  let pendingRestore = null; // { state, y }

  navigation.addEventListener('navigate', ev => {
    const t = ev.navigationType;
    if (t === 'push' || t === 'traverse') saveLeaving(curIdx());
    save(db);
  });

  navigation.addEventListener('currententrychange', ev => {
    const t = ev.navigationType;
    const cur = curIdx();
    const from = ev.from ? ev.from.index : -1;
    if (t === 'push') {
      // 先の履歴は捨てられる
      Object.keys(db.e).forEach(k => { if (Number(k) > cur) delete db.e[k]; });
      const e = ensure(cur);
      e.cameFrom = from >= 0 && from < cur ? from : null;
      e.state = null; e.y = 0;
      pendingRestore = null;
    } else if (t === 'traverse') {
      const e = entry(cur);
      pendingRestore = e && e.state ? { state: e.state, y: e.y || 0 } : null;
      if (pendingRestore) restoreState(pendingRestore.state);
    }
    // replace：同じ画面の中の書きかえ（?child=… を消すなど）。来る前の画面はそのまま
    save(db);
  });

  // ===== スクロール位置をもどす =====
  let restoreY = null, restoreUntil = 0, userMoved = false;
  ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(n => window.addEventListener(n, () => { if (restoreY != null) userMoved = true; }, { passive: true, capture: true }));
  function tryScroll() {
    if (restoreY == null) return;
    if (userMoved || Date.now() > restoreUntil) { restoreY = null; return; }
    const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    if (max >= restoreY - 2) { window.scrollTo(0, restoreY); restoreY = null; return; }
    window.scrollTo(0, max);
  }
  function scheduleScroll(y) {
    if (!y || y < 1) { restoreY = null; return; }
    restoreY = y; restoreUntil = Date.now() + 2500; userMoved = false;
    [0, 50, 150, 350, 700, 1200, 2000].forEach(ms => setTimeout(tryScroll, ms));
  }

  // ===== ボタン =====
  function backTarget() {
    const cur = curIdx();
    const e = entry(cur);
    if (!e || e.cameFrom == null) return null;
    const p = entry(e.cameFrom);
    // 来る前の画面が記録されていなくても、番号が前なら history.go でもどれる
    if (e.cameFrom >= cur) return null;
    return { steps: e.cameFrom - cur, prev: p || null };
  }
  window.leoBackGo = function () {
    const t = backTarget();
    if (!t) return;
    try { history.go(t.steps); } catch (e) {}
  };

  function topBackButton(view) {
    const cands = [...view.querySelectorAll('button.back, a.back')].filter(b => b.id !== BTN_ID && /^←/.test(b.textContent.trim()) && !/前の/.test(b.textContent));
    // 画面のいちばん上にある戻るボタン（レオへ／事業所えらびへ／トップへ など）
    return cands.find(b => {
      const all = [...view.querySelectorAll('*')];
      return all.indexOf(b) < 6;
    }) || null;
  }
  function placeButton() {
    const view = document.getElementById('view');
    if (!view) return;
    const t = backTarget();
    const existing = document.getElementById(BTN_ID);
    if (!t) { if (existing) existing.remove(); return; }
    const anchor = topBackButton(view);
    // 「← レオへ」が来る前の画面（レオのホーム）と同じ行き先のときは、同じことをする2つ目のボタンは出さない
    if (anchor && /レオへ/.test(anchor.textContent) && t.prev && screenOf(t.prev.hash) === 'leo') { if (existing) existing.remove(); return; }
    if (existing) {
      if (anchor && existing.previousElementSibling === anchor) return;
      if (!anchor && existing.parentElement === view && view.firstElementChild === existing) return;
      existing.remove();
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = BTN_ID;
    btn.className = 'back leo-back-btn';
    btn.textContent = '← もどる';
    btn.setAttribute('aria-label', '来る前の画面にもどる');
    btn.addEventListener('click', () => window.leoBackGo());
    if (anchor) anchor.insertAdjacentElement('afterend', btn);
    else view.insertAdjacentElement('afterbegin', btn);
  }

  let placePending = false;
  function schedulePlace() {
    if (placePending) return;
    placePending = true;
    setTimeout(() => { placePending = false; placeButton(); tryScroll(); }, 0);
  }
  const view0 = document.getElementById('view');
  if (view0) new MutationObserver(schedulePlace).observe(view0, { childList: true, subtree: true });

  window.addEventListener('hashchange', () => {
    const r = pendingRestore;
    pendingRestore = null;
    if (r) {
      // 描き終わったあとに、開いていた「くわしく見る」とスクロール位置をもどす
      setTimeout(() => { restoreDetails(r.state); scheduleScroll(r.y); schedulePlace(); }, 0);
    } else {
      restoreY = null;
      schedulePlace();
    }
  });
  schedulePlace();

  // テスト用
  window.leoBackDebug = () => ({ db: load(), cur: curIdx(), target: backTarget() });
})();
