-- 他社が管理する児童へ送るレオの金額：月の確定状況と保護者の確認（読み取りのみ）
create or replace function public.leo_jgs_review(p_ym text)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  a date;
  b date;
begin
  if not public.leo_jg_staff() then
    raise exception '会長・レオの管理者・請求担当のみ';
  end if;
  if p_ym is null or p_ym !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception '対象月が正しくありません';
  end if;
  a := (p_ym || '-01')::date;
  b := (a + interval '1 month' - interval '1 day')::date;
  return jsonb_build_object(
    'confirmed', exists (
      select 1 from public.staff_todo t
      where t.source_key = 'leo:close:' || p_ym || ':nikki' and t.status = 'done'
    ),
    'holidays', coalesce((select jsonb_agg(h.d order by h.d) from public.jp_holidays h where h.d between a and b), '[]'::jsonb),
    'parents', coalesce((
      select jsonb_agg(jsonb_build_object('child', x.child, 'confirm', x.confirm, 'comment', x.comment))
      from (
        select distinct on (k.child) k.child, c.confirm, c.comment
        from public.leo_jg_kanri k
        join public.leo_confirm_links l
          on l.month = p_ym
         and regexp_replace(l.child, '[[:space:]　]', '', 'g') = regexp_replace(k.child, '[[:space:]　]', '', 'g')
        join public.leo_confirmations c on c.token = l.token
        where k.pattern = 'B'
        order by k.child, c.id desc
      ) x
      where x.confirm = '相違があります'
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.leo_jgs_review(text) from public, anon;
grant execute on function public.leo_jgs_review(text) to authenticated;
