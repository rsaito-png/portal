/* 星心会ニュース（2026-12-29）
   総合トップ（出退勤打刻・今日のお仕事占い・番頭さんと一服の下）の #seishinkai_news に
   ./seishinkai_news.json の最新号（items[0]）を表示する。
   1件のデータは sections 形式（lead / sections:[{heading,text}] / closing）と body 文字列（改行区切り）の両方に対応。
   文字はすべて textContent で入れる（XSS防止）。読み込みに失敗したら枠ごと隠すだけで、ポータルの他の動きには影響しない。 */
(function () {
  'use strict';
  var CSS = [
    '.sk-news{margin:14px 0 18px;padding:16px 16px 14px;background:#fffdf7;border:1px solid #e6d8bd;border-left:6px solid #e9b949;border-radius:18px;box-shadow:0 6px 18px -14px rgba(60,45,20,.45);color:#2b2723;line-height:1.8;font-size:15px;overflow-wrap:anywhere}',
    '.sk-news[hidden]{display:none!important}',
    '.sk-news .sk-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 6px}',
    '.sk-news .sk-label{font-weight:700;font-size:14px;letter-spacing:.06em;color:#8a5a1f;background:#fbf0d6;border-radius:999px;padding:2px 12px}',
    '.sk-news .sk-date{font-size:13px;color:#7a6a55;margin-left:auto}',
    '.sk-news .sk-title{margin:4px 0 8px;font-size:19px;line-height:1.45;font-weight:700;color:#3b3024}',
    '.sk-news .sk-lead{margin:0 0 10px}',
    '.sk-news .sk-sec{margin:10px 0 0;padding:8px 0 0;border-top:1px dashed #eadfc8}',
    '.sk-news .sk-h{margin:0 0 4px;font-size:16px;line-height:1.5;font-weight:700;color:#2f7350}',
    '.sk-news .sk-p{margin:0 0 6px}',
    '.sk-news .sk-chair{margin:12px 0 0;padding:10px 14px;background:#fff6e3;border:1px solid #efdcb0;border-left:5px solid #e9b949;border-radius:12px}',
    '.sk-chair-msg{line-height:1.8;color:#2b2723;font-size:15px;overflow-wrap:anywhere}',
    '.sk-chair-msg .sk-chair-p{margin:0 0 6px}',
    '@media (min-width:900px){.sk-chair-msg{font-size:17px}}',
    '.sk-news .sk-chair-h{font-weight:700;font-size:.92em;color:#8a5a1f;margin:0 0 4px}',
    '.sk-news .sk-chair-p{margin:0 0 4px}',
    '.sk-news .sk-close{margin:12px 0 0;padding-top:8px;border-top:1px dashed #eadfc8}',
    '.sk-news .sk-more{display:inline-block;width:auto;margin:12px 0 0;padding:7px 16px;font-size:14px;line-height:1.4;border-radius:999px;border:1px solid #d8c49a;background:#fff;color:#6b4a1c;cursor:pointer;box-shadow:none}',
    '.sk-news .sk-back{margin-top:10px}',
    '.sk-news .sk-back[hidden]{display:none!important}',
    '.sk-news .sk-old{margin-top:10px;padding:10px 12px;background:#fffaf0;border:1px solid #efe4cf;border-radius:12px}',
    '.sk-news .sk-old .sk-title{font-size:17px}',
    '@media (max-width:480px){.sk-news{padding:13px 12px 12px;border-radius:14px;font-size:14.5px}.sk-news .sk-title{font-size:17.5px}.sk-news .sk-h{font-size:15.5px}}',
    '@media (min-width:900px){.sk-news{padding:22px 26px 20px;font-size:17px}.sk-news .sk-title{font-size:24px}.sk-news .sk-h{font-size:19px}.sk-news .sk-label{font-size:16px}.sk-news .sk-date{font-size:15px}.sk-news .sk-more{font-size:16px}}'
  ].join('');

  function ensureStyle() {
    if (document.getElementById('sk-news-style')) return;
    var s = document.createElement('style');
    s.id = 'sk-news-style';
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }
  function mk(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null && text !== '') n.textContent = String(text);
    return n;
  }
  function fmtDate(d) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || ''));
    return m ? (Number(m[1]) + '年' + Number(m[2]) + '月' + Number(m[3]) + '日') : String(d || '');
  }
  function paras(parent, text, cls) {
    String(text == null ? '' : text).split(/\n+/).forEach(function (line) {
      line = line.trim();
      if (line) parent.appendChild(mk('p', cls, line));
    });
  }
  function article(item, old) {
    item = item || {};
    var art = mk('article', old ? 'sk-old' : 'sk-latest');
    var head = mk('div', 'sk-head');
    head.appendChild(mk('span', 'sk-label', old ? 'バックナンバー' : '📰 星心会ニュース'));
    if (item.date) { var t = mk('time', 'sk-date', fmtDate(item.date)); t.setAttribute('datetime', String(item.date)); head.appendChild(t); }
    art.appendChild(head);
    if (item.title) art.appendChild(mk(old ? 'h3' : 'h2', 'sk-title', item.title));
    if (item.lead) paras(art, item.lead, 'sk-lead');
    var secs = Array.isArray(item.sections) ? item.sections.filter(function (s) { return s && (s.heading || s.text); }) : [];
    if (secs.length) {
      secs.forEach(function (s) {
        var sec = mk('section', 'sk-sec');
        if (s.heading) sec.appendChild(mk('h3', 'sk-h', s.heading));
        if (s.text) paras(sec, s.text, 'sk-p');
        art.appendChild(sec);
      });
    } else if (item.body) {
      paras(art, typeof item.body === 'string' ? item.body : (Array.isArray(item.body) ? item.body.join('\n') : ''), 'sk-p');
    }
    if (item.closing) paras(art, item.closing, 'sk-close');
    return art;
  }
  function paint(box, items) {
    box.textContent = '';
    box.appendChild(article(items[0], false));
    var rest = items.slice(1);
    if (rest.length) {
      var label = '過去のニュースを見る（ほか' + rest.length + '件）';
      var btn = mk('button', 'sk-more', label);
      btn.type = 'button';
      btn.setAttribute('aria-expanded', 'false');
      var back = mk('div', 'sk-back');
      back.hidden = true;
      rest.forEach(function (it) { back.appendChild(article(it, true)); });
      btn.addEventListener('click', function () {
        var open = back.hidden;
        back.hidden = !open;
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        btn.textContent = open ? '過去のニュースを閉じる' : label;
      });
      box.appendChild(btn);
      box.appendChild(back);
    }
    box.hidden = false;
  }

  var cache = null, pending = null;
  function load() {
    if (cache) return Promise.resolve(cache);
    if (pending) return pending;
    pending = fetch('./seishinkai_news.json?v=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (j) { cache = j; pending = null; return j; })
      .catch(function () { pending = null; return null; });
    return pending;
  }
  function hideAll() {
    Array.prototype.forEach.call(document.querySelectorAll('.sk-news'), function (b) { b.hidden = true; });
  }
  // 独立した「会長からひとこと」枠（#chair_message）。data.chairMessage = {date, text}
  function paintChair(data) {
    var boxes = document.querySelectorAll('#chair_message');
    if (!boxes.length) return;
    var cm = data && data.chairMessage && typeof data.chairMessage === 'object' ? data.chairMessage : null;
    var text = cm && typeof cm.text === 'string' ? cm.text.trim() : '';
    Array.prototype.forEach.call(boxes, function (box) {
      try {
        box.textContent = '';
        if (!text) { box.hidden = true; return; }
        var wrap = mk('div', 'sk-chair-msg');
        paras(wrap, text, 'sk-chair-p');
        if (cm.image && typeof cm.image === 'string') {
          var fig = mk('figure', 'sk-chair-fig'); fig.style.margin = '8px 0 0';
          var a = document.createElement('a'); a.href = cm.image; a.target = '_blank'; a.rel = 'noopener';
          var img = document.createElement('img'); img.src = cm.image; img.alt = cm.imageCaption || '記事の写真'; img.loading = 'lazy';
          img.style.cssText = 'display:block;max-width:100%;max-height:480px;border-radius:8px;border:1px solid #efdcb0';
          a.appendChild(img); fig.appendChild(a);
          if (cm.imageCaption) { var fc = document.createElement('figcaption'); fc.textContent = cm.imageCaption; fc.style.cssText = 'font-size:.85em;color:#8a5a1f;margin-top:4px'; fig.appendChild(fc); }
          wrap.appendChild(fig);
        }
        box.appendChild(wrap);
        box.hidden = false;
        var hint = document.getElementById('tf_chair_date');
        if (hint) hint.textContent = cm.date ? fmtDate(cm.date) : '';
      } catch (e) { try { box.hidden = true; } catch (e2) {} }
    });
  }
  function fill() {
    var boxes = Array.prototype.filter.call(document.querySelectorAll('.sk-news'), function (b) { return b.getAttribute('data-sk-done') !== '1'; });
    var chairs = Array.prototype.filter.call(document.querySelectorAll('#chair_message'), function (b) { return b.getAttribute('data-cm-done') !== '1'; });
    if (!boxes.length && !chairs.length) return;
    ensureStyle();
    load().then(function (data) {
      if (data) { paintChair(data); Array.prototype.forEach.call(document.querySelectorAll('#chair_message'), function (b) { b.setAttribute('data-cm-done', '1'); }); }
      else Array.prototype.forEach.call(document.querySelectorAll('#chair_message'), function (b) { b.hidden = true; });
      var items = data && Array.isArray(data.items) ? data.items.filter(function (x) { return x && typeof x === 'object'; }) : [];
      Array.prototype.forEach.call(document.querySelectorAll('.sk-news'), function (box) {
        if (box.getAttribute('data-sk-done') === '1') return;
        try {
          if (!items.length) { box.hidden = true; return; }
          paint(box, items);
          box.setAttribute('data-sk-done', '1');
        } catch (e) { try { box.hidden = true; } catch (e2) {} }
      });
    }).catch(hideAll);
  }
  function scan() { try { fill(); } catch (e) {} }

  window.loadSeishinkaiNews = scan;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan); else scan();
  // 画面切り替え（#view の描き直し）で枠が現れたら表示する
  try {
    var target = document.getElementById('view') || document.body;
    if (target && window.MutationObserver) new MutationObserver(scan).observe(target, { childList: true, subtree: true });
  } catch (e) {}
})();
