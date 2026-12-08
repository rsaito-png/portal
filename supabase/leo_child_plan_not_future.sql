-- 次の期の計画書（ひな形・原案）を先に作っても、控えの表 leo_child_plan は、次の期の開始日になるまで前の期のままにする。
-- 開始日を過ぎたら新しい期に切りかわる（毎日 0:05 日本時間に pg_cron で見直す）。
-- 選ぶ計画書：本案の本文がある計画書のうち、開始日が今日（日本時間）以前でいちばん新しいもの。
--   開始日がないものは今日以前として扱う。どれも開始前なら、開始日がいちばん早いもの。
-- RLS・権限は変えない。児童のデータはこのファイルでは変えない。

create or replace function public.leo_current_plan_id(p_child text) returns bigint
language sql stable security definer set search_path = public as $$
  with t as (select (now() at time zone 'Asia/Tokyo')::date d)
  select p.id
  from leo_plans p, t
  where replace(replace(p.child, '　', ''), ' ', '') = replace(replace(p_child, '　', ''), ' ', '')
    and length(btrim(coalesce(p.honan, ''))) > 0
  order by (p.start_on is null or p.start_on <= t.d) desc,
    case when p.start_on is null or p.start_on <= t.d then p.start_on end desc nulls last,
    case when p.start_on > t.d then p.start_on end asc,
    p.term_no desc, p.id desc
  limit 1
$$;

create or replace function public.leo_sync_child_plan_from_plan(p_id bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  p record;
  body text;
  term text;
  period text;
  cur_id bigint;
begin
  select child into p from leo_plans where id = p_id;
  if not found then return; end if;
  cur_id := public.leo_current_plan_id(p.child);
  if cur_id is null then return; end if;
  select * into p from leo_plans where id = cur_id;
  body := regexp_replace(regexp_replace(p.honan, '(^|\n)#T ', E'\\1', 'g'), '(^|\n)#R ', E'\\1', 'g');
  term := case when p.term_no is null then null else p.term_no::text || '期' end;
  period := case
    when p.start_on is null or p.end_on is null then null
    else format('令和%s年%s月%s日 〜 令和%s年%s月%s日',
      extract(year from p.start_on)::int - 2018, extract(month from p.start_on)::int, extract(day from p.start_on)::int,
      extract(year from p.end_on)::int - 2018, extract(month from p.end_on)::int, extract(day from p.end_on)::int)
  end;
  insert into leo_child_plan as c (name, term, period, body, updated_at)
  values (p.child, term, period, body, now())
  on conflict (name) do update set
    term = excluded.term,
    period = excluded.period,
    body = excluded.body,
    updated_at = excluded.updated_at
  where c.term is distinct from excluded.term
     or c.period is distinct from excluded.period
     or c.body is distinct from excluded.body;
end $$;

-- 毎日の見直し：開始日を過ぎた期へ控えを切りかえる
create or replace function public.leo_refresh_child_plans() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select distinct child from leo_plans where length(btrim(coalesce(honan, ''))) > 0 loop
    perform public.leo_sync_child_plan_from_plan(public.leo_current_plan_id(r.child));
  end loop;
end $$;

revoke all on function public.leo_current_plan_id(text) from public, anon;
grant execute on function public.leo_current_plan_id(text) to authenticated;
revoke all on function public.leo_refresh_child_plans() from public, anon, authenticated;

select cron.schedule('leo-child-plan-refresh', '5 15 * * *', 'select public.leo_refresh_child_plans()');
