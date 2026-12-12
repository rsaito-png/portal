// 会長ページ「📌 お知らせ」欄（会長承認 2026-12-12）。中身は SQL の chair_notices()（supabase/chair_notice.sql）。会長だけ。
// ページを開いたときに数えて出すだけ。何もないグループは出さず、全部なければ欄ごと出さない。チャットには送らない（休みの前日17時のチャットは pg_cron 側）。
function chairNoticeCss() {
  if (document.getElementById('cn_css')) return;
  document.head.insertAdjacentHTML('beforeend', '<style id="cn_css">' + [
    'html body.ui-app .cn{padding:0!important;overflow:hidden;margin:12px 0}',
    'html body.ui-app .cn .cn-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:12px 18px;background:linear-gradient(100deg,#2c3a6b,#4b5a94);color:#fff6e4;position:relative}',
    'html body.ui-app .cn .cn-top::after{content:"";position:absolute;right:70px;top:10px;width:6px;height:6px;border-radius:50%;background:#e9b949;box-shadow:18px 14px 0 -1px #fff6e4,40px 4px 0 -2px #e9b949,120px 20px 0 -2px #fff6e4}',
    'html body.ui-app .cn .cn-top b{font-family:"Kaisei Opti",serif;font-size:22px;letter-spacing:.04em;color:#fff6e4}',
    'html body.ui-app .cn .cn-when{font-size:13px;opacity:.85}',
    'html body.ui-app .cn .cn-g{padding:14px 18px 12px;border-top:1px solid #eee6d4}',
    'html body.ui-app .cn .cn-gh{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-weight:700;font-size:18px;margin-bottom:8px}',
    'html body.ui-app .cn .cn-ic{width:30px;height:30px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:17px;flex:none}',
    'html body.ui-app .cn .cn-cnt{margin-left:auto;font-size:13px;font-weight:700;border-radius:999px;padding:2px 10px;background:#f3ecdc;color:#4f6157}',
    'html body.ui-app .cn .cn-it{position:relative;border-radius:14px;padding:10px 12px 10px 16px;margin:8px 0;background:#fffefa;border:1px solid #eee6d4}',
    'html body.ui-app .cn .cn-it::before{content:"";position:absolute;left:0;top:10px;bottom:10px;width:5px;border-radius:0 4px 4px 0;background:#c4452c}',
    'html body.ui-app .cn .cn-it.amber::before{background:#e9b949}html body.ui-app .cn .cn-it.info::before{background:#4b5a94}',
    'html body.ui-app .cn .cn-tag{display:inline-block;font-size:12px;font-weight:700;border-radius:999px;padding:1px 9px;margin-right:6px;vertical-align:2px;background:#c4452c;color:#fff}',
    'html body.ui-app .cn .cn-it.amber .cn-tag{background:#e9b949;color:#3d2f05}html body.ui-app .cn .cn-it.info .cn-tag{background:#4b5a94;color:#fff}',
    'html body.ui-app .cn .cn-t{font-size:18px;font-weight:700;line-height:1.45}',
    'html body.ui-app .cn .cn-d{font-size:15px;color:#3d4d45;margin-top:4px;line-height:1.6}',
    'html body.ui-app .cn .cn-d b,html body.ui-app .cn .cn-nm b{color:#c4452c}',
    'html body.ui-app .cn .cn-sub{font-size:14px!important;line-height:1.5;color:#7a857e;margin-top:2px}',
    'html body.ui-app .cn .cn-nw{white-space:nowrap}',
    'html body.ui-app .cn a.cn-link{display:inline-block;margin-top:6px;font-size:14px;font-weight:700;color:#1f5d3f;text-decoration:none;border-bottom:1.5px dashed #1f5d3f}',
    'html body.ui-app .cn .cn-chk{margin:8px 0 2px;border:1.5px dashed #b88a00;background:repeating-linear-gradient(135deg,#fff8e1,#fff8e1 10px,#fff3cc 10px,#fff3cc 20px);border-radius:12px;padding:8px 12px;font-size:15px;line-height:1.7;color:#5c3b00}',
    'html body.ui-app .cn .cn-stamp{display:inline-block;border:2px solid #b5641a;color:#b5641a;border-radius:6px;padding:0 6px;font-weight:700;font-size:13px;transform:rotate(-3deg);margin-right:6px;background:#fffaf0}',
    'html body.ui-app .cn details.cn-fold{margin:6px 0 0;border:0!important;background:none!important;box-shadow:none!important;padding:0!important}',
    'html body.ui-app .cn details.cn-fold summary{cursor:pointer;font-size:14px;color:#4f6157;list-style:none}',
    'html body.ui-app .cn details.cn-fold summary::before{content:"▸ "}html body.ui-app .cn details.cn-fold[open] summary::before{content:"▾ "}',
    'html body.ui-app .cn details.cn-fold ul{margin:6px 0 0 18px;padding:0;font-size:14px;color:#4f6157;line-height:1.6}',
    'html body.ui-app .cn .cn-foot{padding:8px 18px 12px;font-size:13px;color:#7a857e;border-top:1px dashed #eee6d4}',
    '@media (min-width:960px){html body.ui-app .cn .cn-top{padding:16px 26px}html body.ui-app .cn .cn-top b{font-size:34px}html body.ui-app .cn .cn-when{font-size:19px}html body.ui-app .cn .cn-g{padding:20px 26px 16px}html body.ui-app .cn .cn-gh{font-size:28px;gap:12px}html body.ui-app .cn .cn-ic{width:44px;height:44px;font-size:25px}html body.ui-app .cn .cn-cnt{font-size:18px;padding:3px 14px}html body.ui-app .cn .cn-it{padding:14px 18px 14px 24px;margin:12px 0}html body.ui-app .cn .cn-tag{font-size:17px;padding:2px 12px}html body.ui-app .cn .cn-t{font-size:28px}html body.ui-app .cn .cn-d{font-size:22px}html body.ui-app .cn .cn-sub{font-size:19px!important}html body.ui-app .cn a.cn-link{font-size:20px}html body.ui-app .cn .cn-chk{font-size:21px;padding:12px 16px}html body.ui-app .cn .cn-stamp{font-size:18px}html body.ui-app .cn details.cn-fold summary{font-size:20px}html body.ui-app .cn details.cn-fold ul{font-size:20px}html body.ui-app .cn .cn-foot{font-size:18px}}',
    '@media (max-width:600px){html body.ui-app .cn .cn-top{padding:10px 14px}html body.ui-app .cn .cn-top b{font-size:19px}html body.ui-app .cn .cn-g{padding:12px 12px 10px}html body.ui-app .cn .cn-t{font-size:16px}html body.ui-app .cn .cn-d{font-size:14px}html body.ui-app .cn .cn-chk{font-size:14px}html body.ui-app .cn .cn-gh{font-size:16px}}'
  ].join('\n') + '</style>');
}
const cnNames = a => (a || []).map(n => '<span class="cn-nw">' + esc(n) + '</span>').join('・');
function chairNoticeItem(it) {
  const lines = (it.lines || []).map(l => '<div class="cn-d">' + esc(l) + '</div>').join('');
  const names = it.names && it.names.list && it.names.list.length ? '<div class="cn-d cn-nm">' + esc(it.names.label) + '：<b>' + cnNames(it.names.list) + '</b></div>' : '';
  const note = it.note ? '<div class="cn-sub">' + esc(it.note) + '</div>' : '';
  const chk = it.chk ? '<div class="cn-chk"><span class="cn-stamp">' + esc(it.chk.stamp) + '</span>' + esc(it.chk.label) + '：' + cnNames(it.chk.list) + '</div>' : '';
  const link = it.link ? '<a class="cn-link" href="' + esc(it.link.href) + '">' + esc(it.link.label) + ' →</a>' : '';
  return '<div class="cn-it ' + esc(it.tone || '') + '"><div class="cn-t"><span class="cn-tag">' + esc(it.tag || '') + '</span>' + esc(it.title) + '</div>' + lines + names + note + chk + link + '</div>';
}
function chairNoticeHtml(groups) {
  if (!groups || !groups.length) return '';
  const bg = { ht: '#fbe3dc', leo_off: '#e3e7f6' };
  const body = groups.map(g => {
    const fold = g.fold && g.fold.lines && g.fold.lines.length ? '<details class="cn-fold"><summary>' + esc(g.fold.title) + '（' + g.fold.lines.length + '件）</summary><ul>' + g.fold.lines.map(l => '<li>' + esc(l) + '</li>').join('') + '</ul></details>' : '';
    const chat = g.chat_note ? '<div class="cn-sub">' + esc(g.chat_note) + '</div>' : '';
    return '<div class="cn-g"><div class="cn-gh"><span class="cn-ic" style="background:' + (bg[g.key] || '#f3ecdc') + '">' + esc(g.icon || '📌') + '</span>' + esc(g.title) + (g.items && g.items.length ? '<span class="cn-cnt">' + g.items.length + '件</span>' : '') + '</div>'
      + (g.items || []).map(chairNoticeItem).join('') + chat + fold + '</div>';
  }).join('');
  return '<section class="card cn" id="cn"><div class="cn-top"><b>📌 お知らせ</b><span class="cn-when">開いたときに最新の状態を出します</span></div>' + body + '</section>';
}
async function chairNoticeMount() {
  const el = document.getElementById('chair_notice'); if (!el) return;
  try {
    const g = await sb('rpc/chair_notices', { method: 'POST', body: '{}' });
    chairNoticeCss();
    el.innerHTML = chairNoticeHtml(g);
  } catch (e) { el.innerHTML = ''; }
}
