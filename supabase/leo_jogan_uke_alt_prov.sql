-- 上限管理 受付所：
-- 1) 事業所番号をもう1つ持てるようにする（例：あけぼの学園は放デイ 2450200049／センター 2450200022。どちらを入れても開ける）
-- 2) 管理結果に「見込み」（provisional）を持たせる。未着の事業所があるときは見込みの版を積み、先方には出さない
alter table public.leo_jg_office add column if not exists office_no_alt text;
alter table public.leo_jg_result add column if not exists provisional boolean not null default false;
alter table public.leo_jg_result add column if not exists note text;

create or replace function public.leo_jg_check(p_token text, p_office_no text) returns public.leo_jg_link
language plpgsql security definer set search_path = public as $$
declare l public.leo_jg_link; o public.leo_jg_office; n text;
begin
  select * into l from public.leo_jg_link where token = coalesce(p_token, '');
  if not found or l.revoked_at is not null or now() > l.expires_at or l.fail_count >= 10 then return null; end if;
  select * into o from public.leo_jg_office where id = l.office_id;
  n := regexp_replace(translate(coalesce(p_office_no, ''), '０１２３４５６７８９', '0123456789'), '[^0-9]', '', 'g');
  if o.office_no is null or (n <> o.office_no and n is distinct from o.office_no_alt) then
    update public.leo_jg_link set fail_count = fail_count + 1 where id = l.id;
    return null;
  end if;
  return l;
end $$;
revoke all on function public.leo_jg_check(text, text) from public, anon, authenticated;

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
    and exists (select 1 from jsonb_array_elements(x.lines) ln where ln->>'office_id' = o.id::text)
    -- 見込みの版と、見込みの版より前の版（作り直し待ち）は先方に出さない
    and not exists (select 1 from public.leo_jg_result y where y.ym = x.ym and y.child = x.child and y.is_test = x.is_test and y.version >= x.version and y.provisional);
  return jsonb_build_object('ok', true, 'ym', l.ym, 'office_name', o.name, 'office_no', o.office_no, 'service_kind', o.service_kind,
    'deadline', l.deadline, 'expires_at', l.expires_at, 'rows', rows, 'subs', subs, 'results', res, 'is_test', o.is_test,
    'contact_leo', 'rsaito@psr-seishinkai.org');
end $$;
revoke all on function public.leo_jg_open(text, text) from public;
grant execute on function public.leo_jg_open(text, text) to anon, authenticated;
