-- 法定研修 T10（こども性暴力防止法 従事者研修）を「動画を見るだけ」にする。2026-12-16 齊藤さん承認。
-- テストは不要。本人が「視聴しました（受講済みにする）」を押すと、本人の受講記録（結果「参加」）を1件入れる。
-- 受講記録が入ると既存のトリガー ht_todo_done が staff_todo の ht:T10:<職員ID> を「済」にする（テスト合格と同じ流れ）。
-- 本人・事業所・証跡はサーバが決める。ほかの研修（T01 など）には影響しない。冪等。

create or replace function private.ht_mark_own_watched(p_training_id text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_role text := coalesce(auth.role(), auth.jwt() ->> 'role', ''::text);
  v_staff_id text;
  v_name text;
  v_email text;
  v_main text;
  v_subs text[];
  v_tr_name text;
  v_targets text[];
  v_offs text[];
  v_id text;
  v_today date := (pg_catalog.timezone('Asia/Tokyo', pg_catalog.now()))::date;
  v_fy int;
begin
  if auth.uid() is null or v_role <> 'authenticated' then
    raise exception 'ログインが必要です';
  end if;
  if p_training_id is distinct from 'T10' then
    raise exception 'この研修はテストで受講します';
  end if;
  v_staff_id := private.ht_self_staff_id();
  if v_staff_id is null then
    raise exception '名簿とログインが結びついていません';
  end if;
  select s.name, s.email, s.main_office, s.sub_offices
    into v_name, v_email, v_main, v_subs
  from public.ht_staff s
  where s.id = v_staff_id and s.status = '在籍';
  if not found then
    raise exception '名簿とログインが結びついていません';
  end if;
  select t.name, t.target_types
    into v_tr_name, v_targets
  from public.ht_trainings t
  where t.id = p_training_id and t.active;
  if not found then
    raise exception 'この研修はいま受けられません';
  end if;
  select coalesce(array_agg(o.id order by o.sort, o.id), '{}'::text[])
    into v_offs
  from public.ht_offices_t o
  where o.id = any (array[v_main] || coalesce(v_subs, '{}'::text[]))
    and o.id = any (public.ht_offices())
    and ('全事業' = any (v_targets) or o.types operator(pg_catalog.&&) v_targets);
  if coalesce(pg_catalog.array_length(v_offs, 1), 0::int) = 0 then
    raise exception 'この研修の対象事業所ではありません';
  end if;
  v_fy := pg_catalog.date_part('year', v_today)::int
    - case when pg_catalog.date_part('month', v_today)::int >= 4 then 0 else 1 end;
  -- すでに受講済みなら二重に入れない
  select r.id into v_id
  from public.ht_records r
  where r.fy = v_fy and r.staff_id = v_staff_id and r.training_id = p_training_id
    and r.passed in ('合格', '参加')
  order by r.taken_at desc
  limit 1;
  if v_id is not null then
    return pg_catalog.jsonb_build_object('id', v_id, 'passed', '参加', 'already', true);
  end if;
  insert into public.ht_records (
    fy, training_id, training_name, staff_id, staff_name, email, offices,
    score, max_score, rate, passed, impression, plan, source, confirmed_at, confirmed_by
  ) values (
    v_fy, p_training_id, v_tr_name, v_staff_id, v_name, v_email, v_offs,
    null, null, null, '参加', '要点動画（約17分）を視聴', null, 'ポータル', null, null
  )
  returning id into v_id;
  return pg_catalog.jsonb_build_object('id', v_id, 'passed', '参加', 'already', false);
end $function$;

revoke all on function private.ht_mark_own_watched(text) from public;
grant execute on function private.ht_mark_own_watched(text) to authenticated;

create or replace function public.ht_mark_own_watched(p_training_id text)
returns jsonb
language sql
set search_path to ''
as $function$ select private.ht_mark_own_watched(p_training_id) $function$;

revoke all on function public.ht_mark_own_watched(text) from public, anon;  -- 既定権限で anon に付くため外す
grant execute on function public.ht_mark_own_watched(text) to authenticated, service_role;

-- 注意：依頼（staff_todo 120〜124）の文面は変えていない。
-- 当初は下の UPDATE で「テスト」を外す予定だったが、MCP からの実行は staff_todo_guard に
-- 「指示の内容は本人は変えられません」で拒否され、全体が巻き戻った（トリガーは止めていない）。
-- そのため 120〜124 の題名と説明は「→テスト提出」「テストを受ける…10問と感想」のまま。
-- update public.staff_todo
--    set title = '【法定研修】こども性暴力防止法 従事者研修（動画約17分を見て「視聴しました」を押す）',
--        note = replace(note,
--          '要点動画（約17分）を見たら、法定研修の「こども性暴力防止法」から「テストを受ける」で10問と感想を入れてください。',
--          '要点動画（約17分）を見たら、法定研修の「こども性暴力防止法」で「視聴しました（受講済みにする）」を押してください。テストはありません。')
--  where source_key like 'ht:T10:%' and status <> 'done';
