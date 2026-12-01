-- 職員が公式LINE用の文をコピーした時刻を、児童×月の確認リンクに残す。
-- 保護者は読めない。更新は RPC だけ（token などは変えられない）。初回の時刻は上書きしない。
alter table public.leo_confirm_links
  add column if not exists line_sent_at timestamptz,
  add column if not exists line_sent_by uuid references auth.users(id);
comment on column public.leo_confirm_links.line_sent_at is '職員が公式LINE用の文をコピーした時刻。再コピーしても初回を残す。';

create or replace function public.leo_confirm_mark_sent(p_token text)
returns timestamptz
language plpgsql security definer set search_path = public as $$
declare
  at timestamptz;
begin
  if not public.can_manage_for('レオ') then
    raise exception 'レオの職員のみ';
  end if;
  if p_token is null or p_token !~ '^[0-9a-f]{48}$' then
    raise exception 'リンクが正しくありません';
  end if;
  update public.leo_confirm_links
    set line_sent_at = coalesce(line_sent_at, now()),
        line_sent_by = coalesce(line_sent_by, auth.uid())
    where token = p_token
    returning line_sent_at into at;
  if at is null then
    raise exception '確認リンクがありません。';
  end if;
  return at;
end
$$;
revoke all on function public.leo_confirm_mark_sent(text) from public, anon;
grant execute on function public.leo_confirm_mark_sent(text) to authenticated;
