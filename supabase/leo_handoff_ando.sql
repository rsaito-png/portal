-- 月締めの「上限管理の引継ぎ」(leo:close:YYYY-MM:handoff) の担当を、安藤尚子さんへ（2026-12-04 会長指示）。
-- 安藤さんが見つからない・退職のときは、これまで通り会長へ戻る。
create or replace function public.leo_todo_assignee(p_kind text) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    case when p_kind in ('kakunin', 'close', 'jippi', 'jisseki') then
      public.leo_staff_by_name('中村友香')
    end,
    case when p_kind = 'handoff' then
      public.leo_staff_by_name('安藤尚子')
    end,
    case when p_kind = 'handoff' then
      (select p.user_id from public.staff_profiles p where p.active and p.is_chair order by p.user_id limit 1)
    end,
    case when p_kind = 'handoff' then
      (select u.id from auth.users u where lower(u.email) = 'rsaito@psr-seishinkai.org' limit 1)
    end,
    (select user_id from public.staff_profiles where active and office = 'レオ' and duty = '児発管' order by full_name limit 1),
    (select user_id from public.staff_profiles where active and office = 'レオ' and duty = '管理者' order by is_chair desc limit 1)
  );
$$;
revoke all on function public.leo_todo_assignee(text) from public, anon;
