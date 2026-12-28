// レオ新UI 第1弾：レオ専用の6画面ナビゲーション枠（2026-12-28）
// レオの画面（#leo / #leo/...）のときだけ出す。他事業所・トップには一切出さない。
// 既存のハッシュURLはそのまま（リンクを足すだけで、画面の中身・保存処理には触らない）。
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const GROUPS = [
    { key: 'home', label: '① ホーム', href: '#leo', subs: [
      ['今日やること（児発管）', '#leo/home'], ['ヒヤリハット', '#leo/hiyari'], ['シフト', '#leo/shift']] },
    { key: 'nikki', label: '② 日別・日誌', href: '#leo/nikki', subs: [
      ['日誌（LINE下書きもここ）', '#leo/nikki'], ['今日の利用児童', '#leo/kids'], ['LINE報告を書く（旧）', '#leo/line'],
      ['LINEの下書き（旧）', '#leo/linedraft'], ['日誌（児童ごと）', '#leo/diary']] },
    { key: 'cal', label: '③ 月間予定・送迎', href: '#leo/cal', subs: [
      ['利用・送迎予定', '#leo/cal'], ['送迎', '#leo/sougei'], ['来月の利用予定', '#leo/yotei'],
      ['送迎 型表', '#leo/master'], ['送迎 型表（旧）', '#leo/kata']] },
    { key: 'users', label: '④ 利用者・計画', href: '#leo/userinfo', subs: [
      ['利用者情報', '#leo/userinfo'], ['受給者証の入力', '#leo/jukyusha'], ['個別支援計画', '#leo/plan'],
      ['計画 管理表', '#leo/keikaku'], ['アセスメント', '#leo/assess'], ['利用契約書', '#leo/contract'],
      ['モニタリングシート', '#leo/monitoring'], ['初回利用', '#leo/shokai'], ['緊急連絡', '#leo/kinkyu']] },
    { key: 'month', label: '⑤ 月次チェック・請求', href: '#leo/check', subs: [
      ['月末チェック', '#leo/check'], ['実費・Square', '#leo/jippi'], ['上限管理', '#leo/jogan_list'],
      ['国保連請求', '#leo/seikyu'], ['保護者の実績確認', '#leo/kakunin'], ['請求の印', '#leo/shirushi']] },
    { key: 'reports', label: '⑥ 帳票・検索出力', href: '#leo/jidobetsu', subs: [
      ['サービス提供実績記録', '#leo/jidobetsu'], ['サービス提供実績記録表', '#leo/jissekihyo'],
      ['実績記録（児童ごと）', '#leo/jisseki'], ['勤務実績及び利用者の実績表', '#leo/kinmu'],
      ['日誌（児童ごと）', '#leo/diary'], ['直した所', '#leo/edits']] },
  ];
  // 画面 → 柱。ここに無いレオ画面は ① ホーム扱い
  const MAP = {
    '': 'home', home: 'home', hiyari: 'home', shift: 'home',
    nikki: 'nikki', line: 'nikki', linedraft: 'nikki', diary: 'nikki', kids: 'nikki',
    cal: 'cal', sougei: 'cal', sougeiall: 'cal', day: 'cal', yotei: 'cal', kata: 'cal', master: 'cal',
    userinfo: 'users', jukyusha: 'users', plan: 'users', keikaku: 'users', assess: 'users', contract: 'users',
    monitoring: 'users', shokai: 'users', kinkyu: 'users',
    check: 'month', jippi: 'month', jogan: 'month', jogan_list: 'month', jogan_uke: 'month', seikyu: 'month',
    billing: 'month', kakunin: 'month', shirushi: 'month',
    jidobetsu: 'reports', jissekihyo: 'reports', jisseki: 'reports', kinmu: 'reports', edits: 'reports',
  };

  function parse() {
    let h = '';
    try { h = decodeURIComponent(location.hash || ''); } catch (e) { h = location.hash || ''; }
    const parts = h.replace(/^#/, '').split('?')[0].split('/');
    return { id: parts[0] || '', sub: parts[1] || '' };
  }
  const escA = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

  function ensure() {
    let nav = document.getElementById('leo_shell');
    if (nav) return nav;
    const view = document.getElementById('view');
    if (!view || !view.parentNode) return null;
    nav = document.createElement('nav');
    nav.id = 'leo_shell';
    nav.className = 'leo-shell';
    nav.setAttribute('aria-label', 'レオの画面');
    nav.hidden = true;
    view.parentNode.insertBefore(nav, view);
    let subs = document.getElementById('leo_shell_subs');
    if (!subs) {
      subs = document.createElement('div');
      subs.id = 'leo_shell_subs';
      subs.className = 'leo-shell-subs';
      subs.hidden = true;
      view.parentNode.insertBefore(subs, view);
    }
    return nav;
  }

  function sync() {
    const nav = ensure();
    if (!nav) return;
    const subs = document.getElementById('leo_shell_subs');
    const r = parse();
    const home = document.getElementById('home');
    const on = r.id === 'leo' && !(home && home.hidden);
    document.body.classList.toggle('leo-shell-on', on);
    nav.hidden = !on;
    if (subs) subs.hidden = !on;
    if (!on) return;
    const gkey = MAP[r.sub] || (r.sub && /^g\d+$/.test(r.sub) ? 'home' : 'home');
    const g = GROUPS.find(x => x.key === gkey) || GROUPS[0];
    const cur = '#leo' + (r.sub ? '/' + r.sub : '');
    const navHtml = '<div class="leo-shell-title">レオ</div><div class="leo-shell-pillars">' + GROUPS.map(x =>
      '<a class="leo-shell-pillar' + (x.key === g.key ? ' leo-shell-on' : '') + '" href="' + escA(x.href) + '"' +
      (x.key === g.key ? ' aria-current="true"' : '') + '>' + x.label + '</a>').join('') + '</div>';
    if (nav.innerHTML !== navHtml) nav.innerHTML = navHtml;
    if (subs) {
      const list = g.subs || [];
      const subsHtml = list.length ? '<span class="leo-shell-subs-label">' + g.label + '</span>' + list.map(([t, href]) => {
        const active = href === cur || (r.sub === 'day' && href === '#leo/sougei') || (r.sub === 'sougeiall' && href === '#leo/sougei')
          || ((r.sub === 'jogan' || r.sub === 'jogan_uke') && href === '#leo/jogan_list');
        return '<a class="leo-shell-sub' + (active ? ' leo-shell-on' : '') + '" href="' + escA(href) + '"' + (active ? ' aria-current="page"' : '') + '>' + t + '</a>';
      }).join('') : '';
      if (subs.innerHTML !== subsHtml) subs.innerHTML = subsHtml;
      subs.hidden = !list.length;
    }
  }

  window.leoShellSync = sync;
  window.addEventListener('hashchange', () => { sync(); setTimeout(sync, 0); });
  window.addEventListener('load', sync);
  // ログイン後に #home が出るのを拾う
  const home = document.getElementById('home');
  if (home && typeof MutationObserver === 'function') new MutationObserver(sync).observe(home, { attributes: true, attributeFilter: ['hidden'] });
  if (document.readyState !== 'loading') sync(); else document.addEventListener('DOMContentLoaded', sync);
})();
