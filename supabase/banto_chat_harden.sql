-- 番頭：search_path の固定と、トリガー関数の不要な実行権限を外す
create or replace function public.banto_norm_name(p text) returns text
  language sql immutable set search_path = public as $$
  select replace(replace(coalesce(p, ''), '　', ''), ' ', '');
$$;

create or replace function public.banto_before() returns trigger
  language plpgsql set search_path = public as $$
begin
  if new.status = 'chair_replied' and old.status is distinct from 'chair_replied' then
    new.staff_seen := false;
  end if;
  return new;
end $$;

revoke all on function public.banto_kick() from public, anon, authenticated;
revoke all on function public.banto_norm_name(text) from public, anon, authenticated;
revoke all on function public.banto_before() from public, anon, authenticated;
