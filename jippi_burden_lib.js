// 実費請求：利用料（利用者負担額）の自動計算（画面 leo_jippi.js から使う。ブラウザと node の両方で動く）
// 児童の名前・受給者証番号はここに書かない（データはすべて Supabase）。
// 規則：無償化＝0円／レオが上限管理＝最新の結果票（テストでない版）のレオの「管理後」／他所が管理＝月ごとの管理結果の「レオの負担額」
//       上限管理なし＝min(総費用額の1割（切り捨て）, 負担上限月額)。総費用額は共生型の計算（leoCostKyosei）。
(function (G) {
  const yen = n => Number(n).toLocaleString('ja-JP') + '円';
  // 入力：children=[{name,cap_monthly,mushouka}]、kanri=[{child,pattern,active}]、results=[leo_jg_result]、kmonth=[leo_jg_kanri_month]（その月のぶん）
  //       costs={児童名:{cost,ask[],warn[]}}（leoJoganSend.leoCostsForMonth の戻り値）。この月にレオを使った児童だけが costs に入る
  // 戻り値：{児童名:{state,amount,source,note,cost,group,ref}}
  //   state: ok＝入れてよい／wait＝結果票待ち／warn＝要確認（金額は入れない）
  function compute(input) {
    const kid = {}, grp = {}, res = {}, km = {};
    (input.children || []).forEach(k => { kid[k.name] = k; });
    (input.kanri || []).forEach(k => { if (k.active !== false) grp[k.child] = k.pattern; });
    (input.results || []).filter(r => !r.is_test).forEach(r => { if (!res[r.child] || r.version > res[r.child].version) res[r.child] = r; });
    (input.kmonth || []).forEach(m => { km[m.child] = m; });
    const out = {};
    Object.keys(input.costs || {}).forEach(name => {
      const k = kid[name], c = input.costs[name] || {}, cost = c.cost == null ? null : Number(c.cost), ask = c.ask || [];
      const o = out[name] = { state: 'warn', amount: null, source: '', note: '', cost, group: 'none', ref: null };
      if (!k) { o.note = '利用者台帳にありません'; return; }
      const cap = Number(k.cap_monthly || 0);
      const own = cost == null ? null : Math.min(Math.floor(cost / 10), cap);   // 管理なしのときの目安
      o.ref = own;
      if (k.mushouka) { o.state = 'ok'; o.amount = 0; o.group = 'mushouka'; o.source = '無償化（利用料は0円）'; return; }
      const g = grp[name] || 'none'; o.group = g;
      if (g === 'A') {
        const r = res[name], l = r && (r.lines || []).find(x => x.office_id === 'leo');
        if (!l) { o.state = 'wait'; o.note = '⚠ 上限管理の結果票がまだありません（レオが管理する人です）'; return; }
        o.state = 'ok'; o.amount = Number(l.after);
        o.source = `上限管理（レオが管理）・結果票 第${r.version}版${r.provisional ? '（見込み）' : ''}のレオの管理後`;
        if (r.provisional) o.note = '見込みの結果票です。他の事業所の結果が届くと変わることがあります';
        return;
      }
      if (g === 'B') {
        const m = km[name];
        if (!m || m.leo_burden == null) { o.state = 'wait'; o.note = '結果票待ち（他の事業所が管理する人です）'; return; }
        o.state = 'ok'; o.amount = Number(m.leo_burden);
        o.source = '上限管理（他の事業所が管理）・管理結果のレオの負担額';
        return;
      }
      if (cost == null || ask.length) { o.note = '⚠ 記録に欠けがあり計算できません：' + (ask[0] || '総費用額が出せません') + (ask.length > 1 ? `（ほか${ask.length - 1}件）` : ''); return; }
      o.state = 'ok'; o.amount = own;
      o.source = `上限管理なし・総費用額${yen(cost)}の1割（${yen(Math.floor(cost / 10))}）と上限${yen(cap)}の小さいほう`;
    });
    return out;
  }
  const api = { compute };
  G.JippiBurden = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
