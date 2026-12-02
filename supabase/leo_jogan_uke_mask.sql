-- 上限管理 受付所：先方の画面に児童氏名を伏字で出す（2026-12-02 齊藤さん「慣例に則って〇山〇男みたいに」）
-- 姓・名それぞれ、1文字目から1つおきに〇にする（山田 太男→〇田〇男、2文字→〇X、1文字→〇）。
-- 伏字はこの関数（サーバー側）で作り、匿名の画面には氏名をそのまま渡さない。
-- 結果票（sheet）も伏字・受給者証番号は下4桁にして渡す。レオ側（ログイン）の結果票は実名のまま。
create or replace function public.leo_jg_mask(p_name text) returns text
language sql immutable set search_path = public as $$
  select coalesce(string_agg(
    (select string_agg(case when i % 2 = 1 then '〇' else substr(part, i, 1) end, '' order by i)
       from generate_series(1, char_length(part)) i), '' order by n), '')
  from regexp_split_to_table(btrim(coalesce(p_name, ''), ' 　'), '[[:space:]　]+') with ordinality t(part, n)
  where part <> ''
$$;
revoke all on function public.leo_jg_mask(text) from public, anon;
grant execute on function public.leo_jg_mask(text) to authenticated;

create or replace function public.leo_jg_open(p_token text, p_office_no text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l public.leo_jg_link; o public.leo_jg_office; rows jsonb; subs jsonb; res jsonb; flags jsonb; prev_ym text;
begin
  l := public.leo_jg_check(p_token, p_office_no);
  if l.id is null then return jsonb_build_object('ok', false); end if;
  update public.leo_jg_link set opened_at = coalesce(opened_at, now()), fail_count = 0 where id = l.id;
  select * into o from public.leo_jg_office where id = l.office_id;
  prev_ym := to_char((l.ym || '-01')::date - interval '1 month', 'YYYY-MM');
  select coalesce(jsonb_agg(jsonb_build_object(
      'key', oc.id,
      'last4', right(coalesce(public.leo_jg_jno(oc, o.is_test), ''), 4),
      'masked', public.leo_jg_mask(oc.child),
      'prev_total', (select r.total_yen from public.leo_jg_sub s join public.leo_jg_sub_row r on r.sub_id = s.id
                      where s.office_id = o.id and s.ym = prev_ym and r.oc_id = oc.id order by s.version desc limit 1),
      'flag_open', exists (select 1 from public.leo_jg_numflag f where f.oc_id = oc.id and f.ym = l.ym and f.resolved_at is null)
    ) order by oc.sort_no, oc.id), '[]'::jsonb) into rows
  from public.leo_jg_office_child oc where oc.office_id = o.id and oc.active;
  select coalesce(jsonb_agg(jsonb_build_object('version', s.version, 'at', s.submitted_at, 'service_kind', s.service_kind, 'contact', s.contact,
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('key', r.oc_id, 'total_yen', r.total_yen, 'num_wrong', r.num_wrong)), '[]'::jsonb) from public.leo_jg_sub_row r where r.sub_id = s.id)
    ) order by s.version), '[]'::jsonb) into subs
  from public.leo_jg_sub s where s.ym = l.ym and s.office_id = o.id;
  -- 結果：その事業所の児童の分だけ。行（lines）はほかの事業所の名前・金額も載る正式な結果票なので、
  -- 結果票そのもの（sheet）は事業所番号を確かめた先方にだけ渡す
  select coalesce(jsonb_agg(jsonb_build_object('key', oc.id, 'last4', right(coalesce(public.leo_jg_jno(oc, o.is_test), ''), 4), 'masked', public.leo_jg_mask(oc.child),
      'version', x.version, 'at', x.created_at, 'result_kind', x.result_kind,
      'after_yen', (select (ln->>'after')::int from jsonb_array_elements(x.lines) ln where ln->>'office_id' = o.id::text limit 1),
      -- 結果票も先方には伏字で渡す（2026-12-02 齊藤さん「結果票も伏字にして」）。決まった項目だけを詰め直し、氏名・番号の全桁は入れない
      'sheet', jsonb_build_object('ym', x.sheet->'ym', 'city_no', x.sheet->'city_no', 'cap', x.sheet->'cap', 'kind', x.sheet->'kind',
        'lines', x.sheet->'lines', 'sumTotal', x.sheet->'sumTotal', 'sumBurden', x.sheet->'sumBurden', 'sumAfter', x.sheet->'sumAfter',
        'made_on', x.sheet->'made_on', 'masked', true,
        'child', public.leo_jg_mask(coalesce(x.sheet->>'child', oc.child)),
        'guardian', public.leo_jg_mask(x.sheet->>'guardian'),
        'jukyusha_no', '…' || right(coalesce(public.leo_jg_jno(oc, o.is_test), x.sheet->>'jukyusha_no', ''), 4))) order by oc.sort_no, x.version), '[]'::jsonb) into res
  from public.leo_jg_office_child oc join public.leo_jg_result x on x.child = oc.child and x.ym = l.ym and x.is_test = o.is_test
  where oc.office_id = o.id and oc.active
    and exists (select 1 from jsonb_array_elements(x.lines) ln where ln->>'office_id' = o.id::text);
  return jsonb_build_object('ok', true, 'ym', l.ym, 'office_name', o.name, 'office_no', o.office_no, 'service_kind', o.service_kind,
    'deadline', l.deadline, 'expires_at', l.expires_at, 'rows', rows, 'subs', subs, 'results', res, 'is_test', o.is_test,
    'contact_leo', 'rsaito@psr-seishinkai.org');
end $$;
revoke all on function public.leo_jg_open(text, text) from public;
grant execute on function public.leo_jg_open(text, text) to anon, authenticated;
