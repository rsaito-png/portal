// 官公需（#kankouju）：入札案件の進み具合の一覧。2026-12-29
// 権限の本体は supabase/kankouju.sql の kankouju_can()（会長と事務のみ）。sct管理者・一般職員は直リンクでも開けない。
// ※公開リポジトリのため、案件の実データ・個人名・入札金額はここに書かないこと（見本モードの行は架空）。
(function () {
  const CSS = ".kj-wrap{background:linear-gradient(180deg,#f6efe1,#ecf1e4);margin:-12px -12px 0}\n.kj{background:transparent;color:#21302a;font-family:\"Zen Maru Gothic\",\"Noto Sans CJK JP\",sans-serif;font-weight:500\n}.kj .kj-head{height:58px;padding:0 36px;background:#fffefa;border-bottom:1px solid #e2d9c4;display:flex;align-items:center;justify-content:space-between;font-family:\"Kaisei Opti\",serif;font-size:20px;font-weight:700\n}.kj .kj-head .back{font-family:\"Zen Maru Gothic\",sans-serif;font-size:14px;font-weight:700;color:#2f7350\n}.kj .viewer{font-family:\"Zen Maru Gothic\",sans-serif;font-size:13px;border:1px solid #e2d9c4;border-radius:30px;padding:5px 12px\n}.kj{max-width:1216px;margin:auto;padding:22px 24px 28px\n}.kj .hero{position:relative;overflow:hidden;background:#2c3a6b;color:#fffaf0;border-radius:6px 28px 6px 28px;padding:24px 30px;display:flex;justify-content:space-between;align-items:center;box-shadow:0 12px 24px -18px #21302a\n}.kj .hero:before{content:\"\";position:absolute;inset:6px;border:1px solid #ffffff30;border-radius:3px 23px 3px 23px;pointer-events:none\n}.kj .kicker{font-size:12px;letter-spacing:.16em;color:#f0d48a;margin-bottom:5px\n}.kj h1{font-family:\"Kaisei Opti\",serif;font-size:39px;line-height:1.2;letter-spacing:.04em\n}.kj h1 small{font-family:\"Zen Maru Gothic\",sans-serif;font-size:16px;letter-spacing:0;margin-left:15px;font-weight:700\n}.kj .hero p.desc{font-size:14px;margin-top:10px;color:#f6efe1\n}.kj .heroart{width:310px;height:105px;flex:none\n}.kj .counts{display:flex;gap:8px;align-items:center;margin:18px 0 12px\n}.kj .chip{border:1px solid #d8ceb7;background:#fffefa;border-radius:999px;padding:8px 14px;font-size:14px;font-weight:700;white-space:nowrap\n}.kj .chip b{margin-left:6px;font-family:\"Kaisei Opti\",serif;font-size:17px\n}.kj .chip.on{background:#2f7350;color:white;border-color:#2f7350\n}.kj .add{margin-left:auto;background:transparent;border-style:dashed;color:#2f7350\n}.kj .legend{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 2px 10px;font-size:13px;color:#4f6157\n}.kj .legend .key{display:flex;gap:14px;align-items:center\n}.kj .key i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:5px;vertical-align:-1px\n}.kj .list{display:grid;gap:9px\n}.kj .row{display:grid;grid-template-columns:92px 420px minmax(0,1fr);align-items:center;background:#fffefa;border:1px solid #e2d9c4;border-radius:16px;min-height:94px;box-shadow:0 7px 16px -16px rgba(33,48,42,.5);position:relative\n}.kj .date{align-self:stretch;display:flex;flex-direction:column;justify-content:center;align-items:center;border-right:2px dashed #e2d9c4;background:#f5f0e3;border-radius:15px 0 0 15px;padding:8px 4px;position:relative\n}.kj .date:before,.kj .date:after{content:\"\";position:absolute;right:-7px;width:12px;height:12px;background:#f1efe2;border-radius:50%\n}.kj .date:before{top:-6px\n}.kj .date:after{bottom:-6px\n}.kj .date small{font-size:11px;color:#4f6157;font-weight:700;text-align:center\n}.kj .date b{font-family:\"Kaisei Opti\",serif;font-size:29px;line-height:1.15\n}.kj .date em{font-style:normal;font-size:11px;color:#4f6157;min-height:13px\n}.kj .date.urgent{background:#f8e8df\n}.kj .date.urgent b,.kj .date.urgent em{color:#b93f28\n}.kj .date.unknown b{color:#8a897b\n}.kj .info{padding:12px 14px 12px 18px;min-width:0\n}.kj .info h3{font-family:\"Kaisei Opti\",serif;font-size:17px;line-height:1.4\n}.kj .info p{font-size:12px;color:#4f6157;margin-top:5px;line-height:1.5\n}.kj .info p span{display:inline\n}.kj .road{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));padding:8px 6px;position:relative\n}.kj .step{border:0;background:none;position:relative;padding:0;color:#6c756d;font-family:inherit;display:flex;flex-direction:column;align-items:center;gap:7px;cursor:pointer;z-index:1\n}.kj .step:before{content:\"\";position:absolute;top:12px;left:-50%;width:100%;border-top:3px dashed #d8cfbb;z-index:-1\n}.kj .step:first-child:before{display:none\n}.kj .step i{font-style:normal;display:grid;place-items:center;width:26px;height:26px;border-radius:50%;background:#fffefa;border:2px solid #d8cfbb;font-size:11px;font-weight:700\n}.kj .step span{font-size:12px;white-space:nowrap;font-weight:700\n}.kj .step.done:before,.kj .step.current:before{border-top:4px solid #2f7350;top:11px\n}.kj .step.done i{background:#2f7350;border-color:#2f7350;color:white\n}.kj .step.done{color:#2f7350\n}.kj .step.current i{width:30px;height:30px;margin:-2px 0;border-radius:7px;transform:rotate(-5deg);background:#c4452c;border:2px solid #c4452c;color:white;box-shadow:0 0 0 3px #f6dfd5;font-family:\"Kaisei Opti\",serif;font-size:14px\n}.kj .step.current span{color:#b73e26\n}.kj .s4 .step.current i{background:#2c3a6b;border-color:#2c3a6b;box-shadow:0 0 0 3px #e1e3ef\n}.kj .s4 .step.current span{color:#2c3a6b\n}.kj .next{border-left:1px solid #eee6d5;padding:8px 14px;align-self:stretch;display:flex;flex-direction:column;justify-content:center;margin-left:8px;font-size:13px;line-height:1.5\n}.kj .next small{font-size:11px;color:#2f7350;font-weight:700;margin-bottom:3px\n}.kj .edit{margin-top:20px;border:2px solid #2c3a6b;background:#fffefa;border-radius:22px;padding:18px 22px;position:relative\n}.kj .edit h2{font-family:\"Kaisei Opti\",serif;font-size:21px;display:flex;gap:10px;align-items:center;flex-wrap:wrap\n}.kj .edit h2 small{font-family: \"Zen Maru Gothic\",sans-serif;font-size:13px;color:#4f6157\n}.kj .demo{background:#2c3a6b;color:white;border-radius:6px;padding:3px 8px;font-size:12px;font-family:\"Zen Maru Gothic\",sans-serif\n}.kj .choices{display:grid;grid-template-columns:repeat(8,1fr);gap:7px;margin:13px 0\n}.kj .choice{border:1px solid #d8ceb7;border-radius:10px;padding:10px 3px;text-align:center;font-size:13px;font-weight:700;background:#fff\n}.kj .choice.sel{background:#c4452c;border-color:#c4452c;color:#fff\n}.kj .savebar{display:flex;gap:10px;align-items:center\n}.kj .memo{flex:1;border:1px solid #d8ceb7;border-radius:10px;padding:10px 12px;color:#4f6157;font-size:13px;background:white\n}.kj .btn{border-radius:10px;padding:10px 18px;font-size:13px;font-weight:700;text-align:center;white-space:nowrap\n}.kj .cancel{border:1px solid #d8ceb7;background:#fff\n}.kj .save{background:#2f7350;color:#fff\n}.kj .editnote{font-size:12px;color:#4f6157;margin-top:9px\n}.kj .fold{margin-top:12px;display:grid;grid-template-columns:1fr 1fr;gap:12px\n}.kj .foldbox{background:#fffefa;border:1px solid #e2d9c4;border-radius:16px;padding:15px 18px;font-size:13px;line-height:1.7\n}.kj .foldbox h3{font-family:\"Kaisei Opti\",serif;font-size:17px;margin-bottom:4px\n}.kj .closed{display:flex;gap:8px\n}.kj .closed b{color:#8b5546;white-space:nowrap\n}.kj footer{text-align:center;color:#6c756d;font-size:12px;margin-top:16px\n}\n@media(min-width:601px){.kj .info{grid-column:2;grid-row:1;align-self:end;padding-bottom:2px\n}.kj .next{grid-column:2;grid-row:2;align-self:start;margin:0;border:0;padding:2px 14px 10px 18px;flex-direction:row;justify-content:flex-start;gap:7px\n}.kj .next small{margin:0;white-space:nowrap;align-self:center;font-size:12px\n}.kj .date{grid-column:1;grid-row:1 / span 2\n}.kj .road{grid-column:3;grid-row:1 / span 2;padding-right:18px;border-left:1px solid #eee6d5;align-self:center\n}}\n@media(max-width:600px){.kj .kj-head{height:52px;padding:0 14px;font-size:16px\n}.kj .kj-head .back{font-size:12px\n}.kj .viewer{font-size:11px;padding:4px 8px\n}.kj{padding:12px 12px 20px\n}.kj .hero{padding:18px 16px;border-radius:5px 22px 5px 22px\n}.kj h1{font-size:30px\n}.kj h1 small{display:block;font-size:13px;margin:5px 0 0\n}.kj .hero p.desc{font-size:12px;max-width:240px;line-height:1.6\n}.kj .heroart{position:absolute;width:130px;height:90px;right:0;top:8px\n}.kj .counts{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:12px 0\n}.kj .chip{padding:7px 5px;font-size:12px;text-align:center\n}.kj .chip b{font-size:14px;margin-left:3px\n}.kj .add{margin:0\n}.kj .legend{font-size:11px;align-items:flex-start;flex-direction:column;gap:5px;margin-bottom:10px\n}.kj .key{gap:10px\n}.kj .list{gap:11px\n}.kj .row{display:grid;grid-template-columns:68px minmax(0,1fr);border-radius:16px;padding:0 0 0\n}.kj .date{grid-row:1;border-radius:15px 0 0 0;padding:9px 2px\n}.kj .date b{font-size:25px\n}.kj .date small,.kj .date em{font-size:10px\n}.kj .date:before,.kj .date:after{display:none\n}.kj .info{grid-column:2;padding:10px 12px\n}.kj .info h3{font-size:16px;line-height:1.4\n}.kj .info p{font-size:11px;margin-top:4px\n}.kj .info p span{display:inline\n}.kj .road{grid-column:1 / -1;padding:12px 3px 9px;margin:0 3px\n}.kj .step span{font-size:10px;letter-spacing:-.04em\n}.kj .step i{width:24px;height:24px\n}.kj .step.current i{width:28px;height:28px\n}.kj .step:before{top:11px\n}.kj .step.done:before,.kj .step.current:before{top:10px\n}.kj .next{grid-column:1/-1;margin:0;border-left:0;border-top:1px dashed #e2d9c4;padding:9px 12px;flex-direction:row;gap:9px;font-size:12px\n}.kj .next small{white-space:nowrap;font-size:12px;margin:0\n}.kj .edit{padding:15px 13px;margin-top:16px;border-radius:20px\n}.kj .edit h2{font-size:18px\n}.kj .choices{grid-template-columns:repeat(4,1fr);gap:6px\n}.kj .choice{padding:10px 1px;font-size:12px\n}.kj .savebar{flex-wrap:wrap;gap:7px\n}.kj .memo{flex-basis:100%\n}.kj .cancel,.kj .save{flex:1\n}.kj .fold{grid-template-columns:1fr\n}.kj .editnote{line-height:1.6\n}}\n.kj button{font-family:inherit;cursor:pointer}\n.kj .kj-head .back{cursor:pointer;background:none;border:0;padding:0}\n.kj .chip{cursor:pointer}\n.kj .choice{cursor:pointer;font-family:inherit;color:inherit}\n.kj .fields{display:grid;grid-template-columns:2fr 1fr 1fr;gap:8px;margin:0 0 10px}\n.kj .fields label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:#4f6157;font-weight:700}\n.kj .fields input{border:1px solid #d8ceb7;border-radius:10px;padding:9px 10px;font:inherit;font-size:13px;background:#fff;color:#21302a;min-width:0}\n.kj .edit .hist{margin-top:8px;font-size:12px;color:#4f6157}\n.kj .edit .hist li{margin-left:16px}\n.kj .msg{margin:8px 0;font-size:13px;color:#b73e26;font-weight:700}\n.kj .more{display:none}\n.kj .qual{display:block;width:100%;text-align:left;background:none;border:0;padding:0;font:inherit;color:inherit;cursor:pointer}\n.kj .closed button{background:none;border:0;padding:0;font:inherit;color:inherit;cursor:pointer;text-align:left}\n@media(max-width:600px){\n.kj .fields{grid-template-columns:1fr 1fr}\n.kj .fields label:first-child{grid-column:1/-1}\n.kj .more{display:block;width:100%;margin-top:11px;border:1px dashed #cdbf9f;background:#fffefa;border-radius:14px;padding:11px;font-size:13px;font-weight:700;color:#2f7350}\n.kj .list.kj-collapsed .row:nth-child(n+6){display:none}\n}\n/* ポータル共通のボタン・見出しの指定に負けないようにする */\nhtml body.ui-app .kj h1,html body.ui-app .kj .hero{color:#fffaf0!important}\nhtml body.ui-app .kj h1{font-family:\"Kaisei Opti\",serif!important;border:0!important}\nhtml body.ui-app .kj h1 small{color:#fffaf0!important}\nhtml body.ui-app .kj main button.step:not(#kjx),html body.ui-app .kj button.step:not(#kjx){background:none!important;border:0!important;color:#6c756d!important;min-height:0!important;padding:0!important;margin:0!important;border-radius:0!important;box-shadow:none!important}\nhtml body.ui-app .kj button.step:not(#kjx).done{color:#2f7350!important}\nhtml body.ui-app .kj button.step:not(#kjx).current span{color:#b73e26!important}\nhtml body.ui-app .kj .s4 button.step:not(#kjx).current span{color:#2c3a6b!important}\nhtml body.ui-app .kj button.chip:not(#kjx){background:#fffefa!important;color:#21302a!important;border:1px solid #d8ceb7!important;border-radius:999px!important;min-height:0!important;margin:0!important;box-shadow:none!important}\nhtml body.ui-app .kj button.chip:not(#kjx).on{background:#2f7350!important;color:#fff!important;border-color:#2f7350!important}\nhtml body.ui-app .kj button.chip:not(#kjx).add{background:transparent!important;color:#2f7350!important;border-style:dashed!important}\nhtml body.ui-app .kj button.choice:not(#kjx){background:#fff!important;color:#21302a!important;border:1px solid #d8ceb7!important;border-radius:10px!important;min-height:0!important;margin:0!important;box-shadow:none!important}\nhtml body.ui-app .kj button.choice:not(#kjx).sel{background:#c4452c!important;border-color:#c4452c!important;color:#fff!important}\nhtml body.ui-app .kj button.qual:not(#kjx),html body.ui-app .kj .closed button:not(#kjx){background:none!important;border:0!important;color:#21302a!important;min-height:0!important;margin:0!important;padding:0!important;box-shadow:none!important;text-align:left!important}\nhtml body.ui-app .kj button.qual:not(#kjx){display:block!important;width:100%!important}\nhtml body.ui-app .kj button.more:not(#kjx){background:#fffefa!important;color:#2f7350!important;border:1px dashed #cdbf9f!important;min-height:0!important;margin-top:11px!important}\nhtml body.ui-app .kj .kj-head button.back:not(#kjx){background:#fffefa!important;color:#2f7350!important;border:1px solid #d8ceb7!important;border-radius:30px!important;min-height:0!important;margin:0!important;padding:4px 12px!important}\nhtml body.ui-app .kj .btn{cursor:pointer}\nhtml body.ui-app .kj h2,html body.ui-app .kj h3{color:#21302a!important;border:0!important}\nhtml body.ui-app .kj input,html body.ui-app .kj select{margin:0!important;min-height:0!important}\n.kj .date small{line-height:1.25}\n\n#kagyo_slot a.kj-tile > span{background:#2c3a6b!important;color:#f6efe1!important;font-family:'Kaisei Opti',serif!important}\n\n/* 2026-12-31 未落札専用ページ(#kankouju/pre)と枝ページ(#kankouju/bid/<id>) */\n.kj .kj-tabs{display:flex;gap:8px;align-items:center;margin:0 0 14px;flex-wrap:wrap}\n.kj .kj-tab{display:inline-flex;align-items:center;gap:6px;padding:9px 16px;border-radius:12px;border:1px solid #d8ceb7;background:#fffefa;color:#4f6157;font-size:14px;font-weight:700;text-decoration:none}\n.kj .kj-tab.on{background:#2c3a6b;color:#fffaf0;border-color:#2c3a6b}\n.kj .kj-tab.pre.on{background:#214e3a;color:#fffaf0;border-color:#214e3a}\n.kj .hero.hero-pre{background:#214e3a}\n.kj .road.road4{grid-template-columns:repeat(4,minmax(0,1fr))}\n.kj .info-links{display:flex;gap:7px;flex-wrap:wrap;margin-top:6px}\n.kj .pill-link{display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:700;text-decoration:none;border:1px solid #b7d3c2;background:#eef5f0;color:#2f7350}\n.kj .pill-link.branch{border-color:#2c3a6b;background:#2c3a6b;color:#fffaf0}\n.kj .pill-link.branch:hover{opacity:.9}\n.kj .br-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px}\n.kj .br-back{display:inline-flex;gap:8px;flex-wrap:wrap}\n.kj .br-card{background:#fffefa;border:1px solid #e2d9c4;border-radius:18px;padding:18px 22px;margin-top:14px;box-shadow:0 7px 16px -16px rgba(33,48,42,.5)}\n.kj .br-card h2{font-family:\"Kaisei Opti\",serif;font-size:20px;color:#21302a;margin:0 0 12px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}\n.kj .br-meta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:12px}\n.kj .br-meta-item{background:#f5f0e3;border-radius:12px;padding:11px 14px}\n.kj .br-meta-item small{display:block;font-size:12px;color:#4f6157;font-weight:700;margin-bottom:3px}\n.kj .br-meta-item b{font-size:15px;color:#21302a;line-height:1.5}\n.kj .br-summary{font-size:14.5px;line-height:1.8;color:#21302a;margin-bottom:12px}\n.kj .br-ul{margin:0;padding-left:20px;display:grid;gap:7px;font-size:14px;line-height:1.7}\n.kj .br-docs{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px}\n.kj .br-doc{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:13px 15px;border-radius:13px;border:1.5px solid #2f7350;background:#eef5f0;color:#1d4d35;font-size:14px;font-weight:700;text-decoration:none;line-height:1.4}\n.kj .br-doc.pdf{border-color:#c4452c;background:#fdf1ec;color:#9a3412}\n.kj .br-doc:hover{opacity:.88}\n.kj .br-todos{display:grid;gap:8px}\n.kj .br-todo{display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border-radius:12px;border:1px solid #e2d9c4;background:#fff;font-size:14px;line-height:1.6;cursor:pointer}\n.kj .br-todo input{width:19px;height:19px;margin-top:2px;flex:none;accent-color:#2f7350;cursor:pointer}\n.kj .br-todo.done{opacity:.6;text-decoration:line-through;background:#f7f5ef}\n.kj .br-todo .td-date{display:inline-block;padding:1px 8px;border-radius:999px;background:#f5f0e3;color:#2c3a6b;font-size:12px;font-weight:700;margin-right:6px;white-space:nowrap}\n.kj .br-notes{white-space:pre-wrap;font-size:14px;line-height:1.8;background:#f9f6ee;border:1px solid #e2d9c4;border-radius:12px;padding:13px 15px}\n.kj .br-editbox{display:grid;gap:10px;margin-top:10px}\n.kj .br-editbox textarea,.kj .br-editbox input{width:100%;box-sizing:border-box;border:1px solid #d8ceb7;border-radius:10px;padding:10px 12px;font:inherit;font-size:14px;background:#fff;color:#21302a}\n.kj .br-addrow{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}\n.kj .br-addrow input{border:1px solid #d8ceb7;border-radius:10px;padding:9px 11px;font:inherit;font-size:13.5px;background:#fff}\n@media(max-width:600px){\n.kj .kj-tabs{display:grid;grid-template-columns:1fr 1fr}\n.kj .kj-tab{justify-content:center;padding:8px 6px;font-size:13px}\n.kj .br-meta{grid-template-columns:1fr}\n.kj .br-card{padding:14px 13px}\n.kj .br-card h2{font-size:18px}\n.kj .br-doc{font-size:13.5px;padding:12px}\n}\nhtml body.ui-app .kj a.kj-tab{text-decoration:none!important}\nhtml body.ui-app .kj a.kj-tab.on{color:#fffaf0!important}\nhtml body.ui-app .kj a.pill-link.branch{color:#fffaf0!important}\n";
  const STOPS = ['見つけた', '検討', '応札', '開札', '落札／辞退', '納品・請求'];
  const STOPS_PRE = ['見つけた', '検討', '応札', '開札'];
  const PRE_STAGES = ['見つけた', '検討', '応札', '開札'];
  const CHOICES = [['見つけた', '見つけた'], ['検討', '検討'], ['応札', '応札'], ['開札', '開札'], ['落札', '落札'], ['辞退・見送り', '辞退'], ['落選', '落選'], ['納品・請求', '納品']];
  const ENDED = ['辞退', '見送り', '落選', '完了'];
  const S = {
    rows: [], mode: 'all', bidId: null, filter: 'active', preFilter: 'all',
    edit: null, add: false, briefEdit: false, expanded: false, msg: '', hist: null, busy: false
  };

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function safeUrl(u) { const s = String(u || '').trim(); return /^https?:\/\//i.test(s) ? s : ''; }
  const isDemo = () => typeof DEMO !== 'undefined' && DEMO;
  function sess() { try { return JSON.parse(localStorage.getItem('sess') || 'null'); } catch (e) { return null; } }
  async function rpc(name, body) {
    const s = sess(); if (!s) throw new Error('ログインが必要です');
    const r = await fetch(C.supabaseUrl + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: C.supabaseKey, Authorization: 'Bearer ' + s.token, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    const t = await r.text();
    if (!r.ok) { let m = ''; try { m = JSON.parse(t).message || ''; } catch (e) {} throw new Error(m || '読み込みに失敗しました'); }
    return t ? JSON.parse(t) : null;
  }
  async function can() {
    if (isDemo()) return ROLE === '事務';
    try { return (await rpc('kankouju_can')) === true; } catch (e) { return false; }
  }
  window.kankoujuCan = can;

  function demoRows() {
    const d = (s) => s ? s + '+09:00' : null;
    const mk = (id, title, issuer, stage, due, label, next, bot, kind, url, brief) => ({
      id, kind: kind || '入札', title, issuer, stage, due_at: d(due), next_at: d(due),
      next_label: label, next_action: next, owner_bot: bot || '', source_url: url || '', brief: brief || {}
    });
    return [
      mk('demo-a', '見本：ポスター等の印刷・発送', '見本の発注者', '落札', '2027-01-04T16:42:00', '契約承認期限', '印刷会社の目処をつける', '印刷入札巡回'),
      mk('demo-b', '見本：交付物件の作成業務', '見本の発注者', '応札', '2027-01-06T00:00:00', '開札', '開札結果を確認する', '印刷入札巡回', '入札', 'https://example.jp/demo-b'),
      mk('demo-c', '見本：市民活動センター運営業務', '見本の発注者', '検討', '2027-01-14T12:00:00', '参加意向', '電話確認と様式準備を進める', '入札案件巡回', '入札', 'https://example.jp/demo-c', {
        budget: '見本：年額 約900万円（税込）', period: '見本：3年間', summary: '見本データの枝ページ表示サンプルです。',
        highlights: ['見本ポイント①：固定費は発注者負担', '見本ポイント②：申込時の名簿登録は不要'],
        docs: [{ label: '見本：検討資料PDF', url: 'https://example.jp/demo.pdf' }],
        todos: [{ date: '1/4朝', text: '見本：担当課へ電話確認', done: false }],
        notes: '見本メモ：ここに収益試算や確認事項を記録できます。'
      }),
      mk('demo-d', '見本：データ入力業務', '見本の発注者', '落札', '2027-01-22T00:00:00', '納品', '入力して納品する', ''),
      mk('demo-e', '見本：封筒の印刷', '見本の発注者', '落札', null, '納期未確認', '要確認：納期', ''),
      mk('demo-f', '見本：補助金の事業', '見本の発注者', '落選', null, '', 'なし', ''),
      mk('demo-q', '見本：入札参加資格', '見本の自治体', '応札', null, '', '審査結果を待つ', '', '資格'),
    ];
  }

  function jst(iso) { return iso ? new Date(new Date(iso).getTime() + 9 * 3600000) : null; }
  function todayJst() { const n = jst(new Date().toISOString()); return Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()); }
  function dayDiff(iso) { const d = jst(iso); if (!d) return null; return Math.round((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - todayJst()) / 86400000); }
  function md(iso) { const d = jst(iso); return d ? (d.getUTCMonth() + 1) + '/' + d.getUTCDate() : ''; }
  function hm(iso) { const d = jst(iso); if (!d) return ''; return (d.getUTCHours() || d.getUTCMinutes()) ? String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0') : ''; }
  function localInput(iso) { const d = jst(iso); if (!d) return ''; const p = (n) => String(n).padStart(2, '0'); return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + 'T' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()); }
  function fromLocal(v) { return v ? v + ':00+09:00' : null; }
  function stopIndex(stage) {
    return { '見つけた': 0, '検討': 1, '応札': 2, '開札': 3, '落札': 4, '辞退': 4, '見送り': 4, '落選': 4, '納品': 5, '請求': 5, '完了': 5 }[stage] ?? 0;
  }
  function sortRows(rows) {
    return rows.slice().sort((a, b) => {
      const x = a.due_at ? new Date(a.due_at).getTime() : Infinity, y = b.due_at ? new Date(b.due_at).getTime() : Infinity;
      return x - y || String(a.id).localeCompare(String(b.id));
    });
  }
  const isEnded = (r) => ENDED.includes(r.stage);
  const bids = () => S.rows.filter(r => r.kind !== '資格');
  const active = () => sortRows(bids().filter(r => !isEnded(r)));
  const preList = () => sortRows(bids().filter(r => PRE_STAGES.includes(r.stage)));
  const hasBrief = (r) => {
    const b = r && r.brief && typeof r.brief === 'object' ? r.brief : {};
    return Boolean(b.summary || (b.docs && b.docs.length) || (b.todos && b.todos.length) || (b.highlights && b.highlights.length) || b.notes);
  };

  function road(r, preOnly) {
    const list = preOnly ? STOPS_PRE : STOPS;
    const cur = stopIndex(r.stage);
    const steps = list.map((lab, i) => {
      let cls = 'future', mark = String(i + 1), text = lab;
      if (i < cur) { cls = 'done'; mark = '✓'; }
      if (i === cur) {
        cls = 'current'; mark = '今';
        if (!preOnly && i === 4) text = r.stage === '落札' ? '落札' : r.stage;
        if (!preOnly && i === 5 && r.stage !== '納品') text = r.stage;
      }
      return '<button type="button" class="step ' + cls + '" data-edit="' + esc(r.id) + '" aria-label="' + esc(r.title) + '：' + esc(text) + '"><i>' + mark + '</i><span>' + esc(text) + '</span></button>';
    }).join('');
    return '<div class="road' + (preOnly ? ' road4' : '') + ' s' + cur + '">' + steps + '</div>';
  }

  function dateBox(r) {
    if (!r.due_at) return '<div class="date unknown"><small>' + esc(r.next_label || '期限未確認') + '</small><b>—</b><em></em></div>';
    const n = dayDiff(r.due_at);
    const em = n === 0 ? '今日' : n > 0 ? 'あと' + n + '日' : (-n) + '日過ぎ';
    const t = hm(r.due_at);
    return '<div class="date' + (n <= 8 ? ' urgent' : '') + '"><small>' + esc(r.next_label || '次の期限') + (t ? ' ' + t : '') + '</small><b>' + md(r.due_at) + '</b><em>' + em + '</em></div>';
  }

  function rowHtml(r, preOnly) {
    const u = safeUrl(r.source_url);
    const bCount = (r.brief && Array.isArray(r.brief.docs)) ? r.brief.docs.length : 0;
    const branchLabel = hasBrief(r) ? ('まとめ・資料' + (bCount ? '(' + bCount + ')' : '') + ' ▸') : '詳細・メモ ▸';
    return '<article class="row">' + dateBox(r) +
      '<div class="info"><h3>' + esc(r.title) + '</h3><p>' + esc(r.issuer) + (r.owner_bot ? '<span>／担当：' + esc(r.owner_bot) + '</span>' : '') + '</p>' +
      '<div class="info-links">' +
        '<a class="pill-link branch" href="#kankouju/bid/' + encodeURIComponent(r.id) + '">' + esc(branchLabel) + '</a>' +
        (u ? '<a class="pill-link" href="' + esc(u) + '" target="_blank" rel="noopener">公募ページ ↗</a>' : '') +
      '</div></div>' +
      road(r, preOnly) +
      '<div class="next"><small>次の一手</small><span>' + esc(r.next_action || '—') + '</span></div></article>';
  }

  function tabsHtml() {
    const preCnt = preList().length;
    return '<div class="kj-tabs">' +
      '<a class="kj-tab' + (S.mode === 'all' ? ' on' : '') + '" href="#kankouju">一覧（すべて）</a>' +
      '<a class="kj-tab pre' + (S.mode === 'pre' ? ' on' : '') + '" href="#kankouju/pre">未落札だけ（仕込み帳）<b>' + preCnt + '</b></a>' +
      '</div>';
  }

  function editHtml() {
    if (S.add) {
      return '<section class="edit" id="kj_edit"><h2><span class="demo">案件を登録</span></h2>' +
        '<div class="fields"><label>件名<input id="kj_title" maxlength="120"></label><label>発注者<input id="kj_issuer" maxlength="60"></label><label>締切<input id="kj_dl" type="datetime-local"></label></div>' +
        '<div class="fields"><label>公募ページのURL（任意）<input id="kj_url" type="url"></label><label>種類<select id="kj_kind" style="border:1px solid #d8ceb7;border-radius:10px;padding:9px;font:inherit"><option>入札</option><option>資格</option></select></label><label></label></div>' +
        (S.msg ? '<p class="msg">' + esc(S.msg) + '</p>' : '') +
        '<div class="savebar"><div class="btn cancel" data-cancel="1">やめる</div><div class="btn save" data-addsave="1">登録する</div></div>' +
        '<div class="editnote">段階は「見つけた」で登録します。メールなどは送信されません。</div></section>';
    }
    const r = S.rows.find(x => x.id === S.edit); if (!r) return '';
    const sel = S.editStage || r.stage;
    const choices = CHOICES.map(([lab, val]) => {
      const on = sel === val || (val === '辞退' && sel === '見送り') || (val === '納品' && (sel === '請求' || sel === '完了'));
      return '<button type="button" class="choice' + (on ? ' sel' : '') + '" data-choice="' + val + '">' + lab + '</button>';
    }).join('');
    const hist = S.hist ? '<div class="hist">履歴<ul>' + (S.hist.length ? S.hist.map(e => {
      const d = jst(e.at); const p = (n) => String(n).padStart(2, '0');
      const when = d ? (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) : '';
      const who = e.source === 'bot' ? esc(e.actor || 'Bot') : e.source === 'seed' ? '初期登録' : '画面';
      const ch = e.stage_from && e.stage_from !== e.stage_to ? esc(e.stage_from) + '→' + esc(e.stage_to) : esc(e.stage_to || '');
      return '<li>' + when + ' ' + who + '：' + ch + (e.next_action_to && e.next_action_to !== e.next_action_from ? '／次の手「' + esc(e.next_action_to) + '」' : '') + (e.note ? '（' + esc(e.note) + '）' : '') + '</li>';
    }).join('') : '<li>まだありません</li>') + '</ul></div>' : '';
    return '<section class="edit" id="kj_edit"><h2><span class="demo">訂正する</span>' + esc(r.title) + '</h2>' +
      '<div class="choices">' + choices + '</div>' +
      '<div class="fields"><label>次の一手<input id="kj_next" maxlength="200" value="' + esc(S.editNext != null ? S.editNext : r.next_action) + '"></label>' +
      '<label>次の期限<input id="kj_due" type="datetime-local" value="' + esc(S.editDue != null ? S.editDue : localInput(r.next_at || r.due_at)) + '"></label>' +
      '<label>期限の呼び名<input id="kj_label" maxlength="20" value="' + esc(S.editLabel != null ? S.editLabel : r.next_label) + '" placeholder="開札・納品など"></label></div>' +
      '<div class="savebar"><input class="memo" id="kj_memo" maxlength="200" placeholder="メモ（任意）：電話で結果がわかりました"><div class="btn cancel" data-cancel="1">やめる</div><div class="btn save" data-save="1">この内容に直す</div></div>' +
      (S.msg ? '<p class="msg">' + esc(S.msg) + '</p>' : '') +
      '<div class="editnote">段階の印を押すと、ここが開きます。誰がいつ直したかは履歴に残ります。メールなどは送信されません。</div>' + hist + '</section>';
  }

  function paintBranch(today) {
    const v = document.getElementById('view');
    const r = S.rows.find(x => x.id === S.bidId);
    if (!r) {
      v.innerHTML = '<div class="kj-wrap"><div class="kj">' +
        '<div class="kj-head"><button type="button" class="back" onclick="location.hash=\'kankouju/pre\'">← 未落札（仕込み帳）</button><span>官公需</span><span class="viewer">会長・事務</span></div>' +
        '<main style="display:block"><p style="padding:20px">案件が見つかりませんでした。</p><p><a href="#kankouju/pre">未落札一覧へ戻る</a></p></main></div></div>';
      return;
    }
    const b = (r.brief && typeof r.brief === 'object') ? r.brief : {};
    const docs = Array.isArray(b.docs) ? b.docs : [];
    const todos = Array.isArray(b.todos) ? b.todos : [];
    const highlights = Array.isArray(b.highlights) ? b.highlights : [];
    const isPre = PRE_STAGES.includes(r.stage);
    const u = safeUrl(r.source_url);

    const docsHtml = docs.length ? '<div class="br-docs">' + docs.map(doc => {
      const du = safeUrl(doc.url); if (!du) return '';
      const isPdf = /pdf|drive\.google\.com/i.test(doc.label + ' ' + du);
      return '<a class="br-doc' + (isPdf ? ' pdf' : '') + '" href="' + esc(du) + '" target="_blank" rel="noopener"><span>' + (isPdf ? '📄 ' : '🔗 ') + esc(doc.label || '資料を開く') + '</span><span>↗</span></a>';
    }).join('') + '</div>' : (u ? '<div class="br-docs"><a class="br-doc" href="' + esc(u) + '" target="_blank" rel="noopener"><span>🔗 公式公募ページ</span><span>↗</span></a></div>' : '<p style="color:#6c756d;font-size:13px">まだ資料リンクは登録されていません。</p>');

    const todosHtml = todos.length ? '<div class="br-todos">' + todos.map((t, i) =>
      '<label class="br-todo' + (t.done ? ' done' : '') + '"><input type="checkbox" data-todo-idx="' + i + '"' + (t.done ? ' checked' : '') + '><span>' +
      (t.date ? '<span class="td-date">' + esc(t.date) + '</span>' : '') + esc(t.text || '') + '</span></label>'
    ).join('') + '</div>' : '<p style="color:#6c756d;font-size:13px">チェック項目はまだありません。</p>';

    const histHtml = S.hist ? (S.hist.length ? '<ul class="br-ul">' + S.hist.map(e => {
      const d = jst(e.at); const p = (n) => String(n).padStart(2, '0');
      const when = d ? (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) : '';
      const who = e.source === 'bot' ? esc(e.actor || 'Bot') : e.source === 'seed' ? '初期登録' : '画面';
      const ch = e.stage_from && e.stage_from !== e.stage_to ? esc(e.stage_from) + '→' + esc(e.stage_to) : esc(e.stage_to || '');
      return '<li>' + when + ' ' + who + '：' + ch + (e.next_action_to && e.next_action_to !== e.next_action_from ? '／次の手「' + esc(e.next_action_to) + '」' : '') + (e.note ? '（' + esc(e.note) + '）' : '') + '</li>';
    }).join('') + '</ul>' : '<p style="color:#6c756d;font-size:13px">履歴はまだありません。</p>') : '<p style="color:#6c756d;font-size:13px">読み込み中…</p>';

    const briefEditor = S.briefEdit ? '<div class="br-editbox">' +
      '<label style="font-size:12px;font-weight:700;color:#4f6157">検討メモ・補足<textarea id="br_notes" rows="5">' + esc(b.notes || '') + '</textarea></label>' +
      '<div class="br-addrow"><input id="br_doc_label" placeholder="追加する資料名（例：質問書案PDF）" style="flex:1;min-width:160px"><input id="br_doc_url" placeholder="https://...（Googleドライブや公式URL）" style="flex:2;min-width:200px"></div>' +
      '<div class="savebar"><div class="btn cancel" data-brief-cancel="1">やめる</div><div class="btn save" data-brief-save="1">メモ・資料を保存</div></div>' +
      '</div>' : '';

    v.innerHTML = '<div class="kj-wrap"><div class="kj">' +
      '<div class="kj-head"><button type="button" class="back" onclick="location.hash=\'kankouju/pre\'">← 未落札（仕込み帳）</button><span>案件まとめ</span><span class="viewer">会長・事務</span></div>' +
      '<main style="display:block">' +
      '<div class="br-head"><div class="br-back">' +
        '<a class="kj-tab pre" href="#kankouju/pre">← 未落札一覧へ</a>' +
        '<a class="kj-tab" href="#kankouju">官公需すべてへ</a>' +
      '</div><button type="button" class="chip" data-edit="' + esc(r.id) + '">段階・期限を直す</button></div>' +
      '<article class="row">' + dateBox(r) +
        '<div class="info"><h3>' + esc(r.title) + '</h3><p>' + esc(r.issuer) + (r.owner_bot ? '<span>／担当：' + esc(r.owner_bot) + '</span>' : '') + '</p></div>' +
        road(r, isPre) +
        '<div class="next"><small>次の一手</small><span>' + esc(r.next_action || '—') + '</span></div>' +
      '</article>' +
      (S.msg && !S.edit ? '<p class="msg">' + esc(S.msg) + '</p>' : '') +
      (S.edit ? editHtml() : '') +
      '<section class="br-card"><h2>📄 資料・PDF・公式リンク</h2>' + docsHtml + '</section>' +
      '<section class="br-card"><h2>📌 案件の要点まとめ</h2>' +
        ((b.budget || b.period) ? '<div class="br-meta">' +
          (b.budget ? '<div class="br-meta-item"><small>予算上限・規模</small><b>' + esc(b.budget) + '</b></div>' : '') +
          (b.period ? '<div class="br-meta-item"><small>期間</small><b>' + esc(b.period) + '</b></div>' : '') +
        '</div>' : '') +
        (b.summary ? '<p class="br-summary">' + esc(b.summary) + '</p>' : '') +
        (highlights.length ? '<ul class="br-ul">' + highlights.map(h => '<li>' + esc(h) + '</li>').join('') + '</ul>' : (!b.summary ? '<p style="color:#6c756d;font-size:13px">要点メモはまだ登録されていません。</p>' : '')) +
      '</section>' +
      '<section class="br-card"><h2>✅ やることチェックリスト</h2>' + todosHtml +
        '<div class="br-addrow">' +
          '<input id="br_td_date" placeholder="時期（例：1/5）" style="width:110px">' +
          '<input id="br_td_text" placeholder="新しいやることを追加…" style="flex:1;min-width:180px">' +
          '<button type="button" class="btn save" data-todo-add="1">追加</button>' +
        '</div>' +
      '</section>' +
      '<section class="br-card"><h2>📝 検討メモ・補足 <button type="button" class="chip" style="margin-left:auto;font-size:12px;padding:5px 12px" data-brief-edit="1">編集・資料追加</button></h2>' +
        (b.notes ? '<div class="br-notes">' + esc(b.notes) + '</div>' : '<p style="color:#6c756d;font-size:13px">まだメモはありません。</p>') +
        briefEditor +
      '</section>' +
      '<section class="br-card"><h2>🕒 変更履歴</h2>' + histHtml + '</section>' +
      '<footer>官公需・枝ページ ／ ' + today + '時点</footer></main></div></div>';
    bind(v);
  }

  function paintPre(today) {
    const v = document.getElementById('view');
    const pre = preList();
    const urgent = pre.filter(r => { const n = dayDiff(r.due_at); return n !== null && n <= 7; });
    const found = pre.filter(r => r.stage === '見つけた');
    const consid = pre.filter(r => r.stage === '検討');
    const bidwait = pre.filter(r => r.stage === '応札' || r.stage === '開札');
    let list = pre;
    if (S.preFilter === 'urgent') list = urgent;
    if (S.preFilter === 'found') list = found;
    if (S.preFilter === 'consid') list = consid;
    if (S.preFilter === 'bidwait') list = bidwait;
    const chip = (k, lab, n) => '<button type="button" class="chip' + (S.preFilter === k ? ' on' : '') + '" data-prefilter="' + k + '">' + lab + '<b>' + n + '</b></button>';
    v.innerHTML = '<div class="kj-wrap"><div class="kj">' +
      '<div class="kj-head"><button type="button" class="back" onclick="location.hash=\'\'">← 星心会ポータル</button><span>官公需 ／ 未落札</span><span class="viewer">会長・事務</span></div>' +
      '<main style="display:block">' + tabsHtml() +
      '<section class="hero hero-pre"><div><div class="kicker">官公需 ／ 未落札・応募前だけを表示 ／ ' + today + '</div><h1>仕込み帳<small>未落札の案件だけ（締切順）</small></h1><p class="desc">見つけた・検討・応札・開札の4宿場に絞って、締切と資料・次の一手を確認します。</p></div>' +
      '<svg class="heroart" viewBox="0 0 310 110" aria-hidden="true"><circle cx="248" cy="36" r="27" fill="#e9b949"/><circle cx="259" cy="27" r="26" fill="#214e3a"/><path d="M0 102 Q65 65 112 81 T205 62 T310 78 V110 H0Z" fill="#2d634b"/><path d="M15 104 Q80 42 132 77 T224 63 T306 91" fill="none" stroke="#f6efe1" stroke-width="2" stroke-dasharray="4 6"/><g transform="translate(165 40) rotate(-5)"><rect x="-3" y="-11" width="35" height="28" rx="3" fill="#f6efe1"/><path d="M-8 -11 L14 -23 L36 -11Z" fill="#c4452c"/><text x="7" y="8" fill="#214e3a" font-size="15" font-family="Kaisei Opti">仕</text></g><path d="M80 18l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#f0d48a"/></svg></section>' +
      '<div class="counts">' + chip('all', '未落札すべて', pre.length) + chip('urgent', '7日以内の急ぎ', urgent.length) + chip('found', '見つけた', found.length) + chip('consid', '検討中', consid.length) + chip('bidwait', '応札・開札待ち', bidwait.length) + '<button type="button" class="chip add" data-add="1">＋ 未落札案件を登録</button></div>' +
      '<div class="legend"><b>次の期限が近い順（落札済み・終了・資格申請は非表示）</b><div class="key"><span><i style="background:#2f7350"></i>通過</span><span><i style="background:#c4452c;border-radius:3px"></i>現在地</span><span>「まとめ・資料」で枝ページを開けます</span></div></div>' +
      '<div class="list">' + (list.length ? list.map(r => rowHtml(r, true)).join('') : '<p style="padding:12px">該当する未落札案件はありません。</p>') + '</div>' +
      (S.msg && !S.edit && !S.add ? '<p class="msg">' + esc(S.msg) + '</p>' : '') +
      ((S.edit || S.add) ? editHtml() : '') +
      '<footer>官公需・仕込み帳 ／ ' + today + '時点</footer></main></div></div>';
    bind(v);
  }

  function paint() {
    const now = jst(new Date().toISOString());
    const today = now.getUTCFullYear() + '年' + (now.getUTCMonth() + 1) + '月' + now.getUTCDate() + '日';
    if (S.mode === 'bid') return paintBranch(today);
    if (S.mode === 'pre') return paintPre(today);

    const v = document.getElementById('view');
    const all = bids();
    const act = active();
    const before = act.filter(r => PRE_STAGES.includes(r.stage));
    const after = act.filter(r => ['落札', '納品', '請求'].includes(r.stage));
    const ended = sortRows(all.filter(isEnded));
    const quals = sortRows(S.rows.filter(r => r.kind === '資格'));
    let list = act;
    if (S.filter === 'before') list = before;
    if (S.filter === 'after') list = after;
    if (S.filter === 'ended') list = ended;
    if (S.filter === 'qual') list = quals;
    const chip = (k, lab, n, cls) => '<button type="button" class="chip' + (S.filter === k ? ' on' : '') + (cls || '') + '" data-filter="' + k + '">' + lab + '<b>' + n + '</b></button>';
    const collapse = !S.expanded && list.length > 5 && window.innerWidth <= 600;
    v.innerHTML = '<div class="kj-wrap"><div class="kj">' +
      '<div class="kj-head"><button type="button" class="back" onclick="location.hash=\'\'">← 星心会ポータル</button><span>官公需</span><span class="viewer">会長・事務</span></div>' +
      '<main style="display:block">' + tabsHtml() +
      '<section class="hero"><div><div class="kicker">その他事業 ／ ' + today + '</div><h1>官公需<small>入札案件の進み具合</small></h1><p class="desc">案件ごとに、今どの宿場にいるかが一目でわかります。</p></div>' +
      '<svg class="heroart" viewBox="0 0 310 110" aria-hidden="true"><circle cx="248" cy="36" r="27" fill="#e9b949"/><circle cx="259" cy="27" r="26" fill="#2c3a6b"/><path d="M0 102 Q65 65 112 81 T205 62 T310 78 V110 H0Z" fill="#3d5080"/><path d="M15 104 Q80 42 132 77 T224 63 T306 91" fill="none" stroke="#f6efe1" stroke-width="2" stroke-dasharray="4 6"/><g fill="#f6efe1"><circle cx="55" cy="80" r="5"/><circle cx="132" cy="77" r="5"/><circle cx="224" cy="63" r="5"/></g><g transform="translate(165 40) rotate(-5)"><rect x="-3" y="-11" width="35" height="28" rx="3" fill="#f6efe1"/><path d="M-8 -11 L14 -23 L36 -11Z" fill="#c4452c"/><text x="7" y="8" fill="#2c3a6b" font-size="15" font-family="Kaisei Opti">宿</text></g><path d="M80 18l3 7 7 3-7 3-3 7-3-7-7-3 7-3z M290 12l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#f0d48a"/></svg></section>' +
      '<div class="counts">' + chip('active', '進行中', act.length) + chip('before', '入札まで', before.length) + chip('after', '落札後', after.length) + chip('ended', '終了', ended.length) + chip('qual', '資格の申請', quals.length) + '<button type="button" class="chip add" data-add="1">＋ 案件を登録</button></div>' +
      '<div class="legend"><b>次の期限が近い順</b><div class="key"><span><i style="background:#2f7350"></i>通過</span><span><i style="background:#c4452c;border-radius:3px"></i>現在地</span><span>印を押して段階を直せます</span></div></div>' +
      '<div class="list' + (collapse ? ' kj-collapsed' : '') + '">' + (list.length ? list.map(r => rowHtml(r, false)).join('') : '<p style="padding:12px">該当する案件はありません。</p>') + '</div>' +
      (collapse ? '<button type="button" class="more" data-more="1">残り' + (list.length - 5) + '件を見る ▾</button>' : '') +
      (S.msg && !S.edit && !S.add ? '<p class="msg">' + esc(S.msg) + '</p>' : '') +
      ((S.edit || S.add) ? editHtml() : '') +
      '<div class="fold"><div class="foldbox"><h3>入札参加資格の申請</h3>' + (quals.length ? quals.map(r => '<button type="button" class="qual" data-edit="' + esc(r.id) + '">' + esc(r.issuer) + '：' + esc(r.next_action || r.stage) + '</button>').join('') : '登録はありません') + '</div>' +
      '<div class="foldbox"><h3>旅を終えた案件　▾</h3>' + (ended.length ? ended.map(r => '<div class="closed"><b>' + esc(r.stage) + '</b><button type="button" data-edit="' + esc(r.id) + '">' + esc(r.issuer) + ' ' + esc(r.title) + '</button></div>').join('') : 'まだありません') + '</div></div>' +
      '<footer>官公需 ／ ' + today + '時点</footer></main></div></div>';
    bind(v);
  }

  function keepInputs() {
    const g = (id) => { const e = document.getElementById(id); return e ? e.value : null; };
    if (S.edit) { S.editNext = g('kj_next'); S.editDue = g('kj_due'); S.editLabel = g('kj_label'); S.editMemo = g('kj_memo'); }
  }

  async function saveBrief(r, nextBrief) {
    if (S.busy) return;
    S.busy = true;
    try {
      if (isDemo()) { r.brief = nextBrief; }
      else { await rpc('kankouju_save_brief', { p_id: r.id, p_brief: nextBrief }); await load(); }
      S.msg = '';
    } catch (e) { S.msg = e.message || '保存できませんでした'; }
    S.busy = false; paint();
  }

  function bind(v) {
    v.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { S.filter = b.dataset.filter; S.expanded = false; paint(); });
    v.querySelectorAll('[data-prefilter]').forEach(b => b.onclick = () => { S.preFilter = b.dataset.prefilter; paint(); });
    v.querySelectorAll('[data-more]').forEach(b => b.onclick = () => { S.expanded = true; paint(); });
    v.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => {
      S.edit = b.dataset.edit; S.add = false; S.editStage = null; S.editNext = null; S.editDue = null; S.editLabel = null; S.msg = '';
      if (S.mode !== 'bid') S.hist = null;
      paint();
      const el = document.getElementById('kj_edit'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      loadHist(S.edit);
    });
    v.querySelectorAll('[data-choice]').forEach(b => b.onclick = () => { keepInputs(); S.editStage = b.dataset.choice; paint(); });
    v.querySelectorAll('[data-cancel]').forEach(b => b.onclick = () => { S.edit = null; S.add = false; S.msg = ''; paint(); });
    v.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { S.add = true; S.edit = null; S.msg = ''; paint(); const el = document.getElementById('kj_edit'); if (el) el.scrollIntoView({ behavior: 'smooth' }); });
    v.querySelectorAll('[data-save]').forEach(b => b.onclick = save);
    v.querySelectorAll('[data-addsave]').forEach(b => b.onclick = addSave);
    v.querySelectorAll('[data-todo-idx]').forEach(cb => cb.onchange = () => {
      const r = S.rows.find(x => x.id === S.bidId); if (!r) return;
      const nb = JSON.parse(JSON.stringify(r.brief || {}));
      if (!Array.isArray(nb.todos)) nb.todos = [];
      const i = Number(cb.dataset.todoIdx);
      if (nb.todos[i]) nb.todos[i].done = cb.checked;
      saveBrief(r, nb);
    });
    v.querySelectorAll('[data-todo-add]').forEach(b => b.onclick = () => {
      const r = S.rows.find(x => x.id === S.bidId); if (!r) return;
      const text = ((document.getElementById('br_td_text') || {}).value || '').trim();
      const date = ((document.getElementById('br_td_date') || {}).value || '').trim();
      if (!text) return;
      const nb = JSON.parse(JSON.stringify(r.brief || {}));
      if (!Array.isArray(nb.todos)) nb.todos = [];
      nb.todos.push({ date, text, done: false });
      saveBrief(r, nb);
    });
    v.querySelectorAll('[data-brief-edit]').forEach(b => b.onclick = () => { S.briefEdit = !S.briefEdit; paint(); });
    v.querySelectorAll('[data-brief-cancel]').forEach(b => b.onclick = () => { S.briefEdit = false; paint(); });
    v.querySelectorAll('[data-brief-save]').forEach(b => b.onclick = () => {
      const r = S.rows.find(x => x.id === S.bidId); if (!r) return;
      const nb = JSON.parse(JSON.stringify(r.brief || {}));
      nb.notes = (document.getElementById('br_notes') || {}).value || '';
      const dl = ((document.getElementById('br_doc_label') || {}).value || '').trim();
      const du = safeUrl((document.getElementById('br_doc_url') || {}).value || '');
      if (dl && du) {
        if (!Array.isArray(nb.docs)) nb.docs = [];
        nb.docs.push({ label: dl, url: du });
      }
      S.briefEdit = false;
      saveBrief(r, nb);
    });
    if (S.edit && S.editMemo) { const m = document.getElementById('kj_memo'); if (m) m.value = S.editMemo; }
  }
  async function loadHist(id) {
    if (isDemo()) { S.hist = []; if (S.edit === id || S.bidId === id) paint(); return; }
    try { const h = await rpc('kankouju_history', { p_id: id }); if (S.edit === id || S.bidId === id) { keepInputs(); S.hist = h || []; paint(); } } catch (e) {}
  }
  async function load() {
    if (isDemo()) { S.rows = S.rows.length ? S.rows : demoRows(); return; }
    S.rows = (await rpc('kankouju_list')) || [];
  }
  async function save() {
    const r = S.rows.find(x => x.id === S.edit); if (!r || S.busy) return;
    keepInputs();
    const stage = S.editStage || r.stage;
    const next = S.editNext != null ? S.editNext : r.next_action;
    const due = fromLocal(S.editDue != null ? S.editDue : localInput(r.next_at || r.due_at));
    const label = S.editLabel != null ? S.editLabel : r.next_label;
    const memo = S.editMemo || '';
    S.busy = true;
    try {
      if (isDemo()) {
        Object.assign(r, { stage, next_action: next, next_at: due, due_at: due, next_label: label });
      } else {
        await rpc('kankouju_save', { p_id: r.id, p_stage: stage, p_next_action: next, p_next_at: due, p_next_label: label, p_note: memo });
        await load();
      }
      S.edit = null; S.msg = '';
    } catch (e) { S.msg = e.message || '保存できませんでした'; }
    S.busy = false; paint();
  }
  async function addSave() {
    const g = (id) => (document.getElementById(id) || {}).value || '';
    const title = g('kj_title').trim(); if (!title) { S.msg = '件名を入れてください'; paint(); return; }
    const id = 'b' + Date.now().toString(36);
    const row = { id, kind: g('kj_kind') || '入札', title, issuer: g('kj_issuer').trim(), stage: '見つけた', next_label: g('kj_dl') ? '締切' : '', next_action: '', owner_bot: '', source_url: g('kj_url').trim(), brief: {} };
    const dl = fromLocal(g('kj_dl'));
    try {
      if (isDemo()) { row.due_at = dl; row.deadline_at = dl; S.rows.push(row); }
      else { await rpc('kankouju_add', { p_id: id, p_title: title, p_issuer: row.issuer, p_stage: '見つけた', p_deadline_at: dl, p_url: row.source_url || null, p_kind: row.kind }); await load(); }
      S.add = false; S.msg = '';
    } catch (e) { S.msg = e.message || '登録できませんでした'; }
    paint();
  }

  function injectCss() { if (document.getElementById('kj_css')) return; const s = document.createElement('style'); s.id = 'kj_css'; s.textContent = CSS; document.head.appendChild(s); }

  window.renderKankouju = async function (sub, sub2) {
    injectCss();
    const v = document.getElementById('view');
    if (!(await can())) { v.innerHTML = '<p>この画面を開く権限がありません。</p><p><a href="#">トップへ</a></p>'; return; }
    v.innerHTML = '<p>読み込み中…</p>';
    S.edit = null; S.add = false; S.briefEdit = false; S.msg = ''; S.hist = null;
    if (sub === 'pre') { S.mode = 'pre'; S.bidId = null; }
    else if (sub === 'bid' && sub2) { S.mode = 'bid'; S.bidId = decodeURIComponent(sub2); }
    else { S.mode = 'all'; S.bidId = null; }
    try { await load(); } catch (e) { v.innerHTML = '<p>' + esc(e.message || '読み込みに失敗しました') + '</p><p><a href="#">トップへ</a></p>'; return; }
    paint();
    if (S.mode === 'bid' && S.bidId) loadHist(S.bidId);
  };

  window.kankoujuTileNote = async function () {
    try {
      if (!isDemo()) S.rows = (await rpc('kankouju_list')) || []; else if (!S.rows.length) S.rows = demoRows();
      const act = active();
      const nx = act.find(r => r.due_at);
      return '進行中' + act.length + '件' + (nx ? '・次の期限 ' + md(nx.due_at) : '');
    } catch (e) { return '入札案件の進み具合'; }
  };
})();
