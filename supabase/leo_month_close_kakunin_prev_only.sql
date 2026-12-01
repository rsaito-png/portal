-- 実績確認の依頼は前月分だけ。当月・先の月の leo:kakunin:YYYY-MM は作らない。
-- 今日やることの「まだN家庭」で、公式の締め依頼（leo:close:YYYY-MM:kakunin）の題名を上書きしない。

create or replace function public.leo_publish_home_todos(p_items jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  it jsonb;
  who uuid;
  nm text;
  tid bigint;
  res jsonb := '[]'::jsonb;
  act text;
  closed jsonb;
  k text;
  ym text;
  cur_ym text;
begin
  if not public.can_leo_home_todo() then
    raise exception '管理者・児発管・事務・大老・監査奉行（安藤・加藤）だけが依頼を出せます';
  end if;
  closed := public.leo_ensure_month_close_todos((timezone('Asia/Tokyo', now()))::date, null);
  cur_ym := to_char((timezone('Asia/Tokyo', now()))::date, 'YYYY-MM');
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    k := it->>'key';
    if coalesce(k, '') !~ '^leo:' or coalesce(it->>'title', '') = '' then continue; end if;
    -- 当月・先の月の実績確認は出さない（12月分の確認リンクが先にあっても依頼にしない）
    if k ~ '^leo:kakunin:\d{4}-\d{2}$' then
      ym := split_part(k, ':', 3);
      if ym >= cur_ym then
        continue;
      end if;
    end if;
    who := public.leo_todo_assignee(case when k like 'leo:close:%' then 'close' else it->>'kind' end);
    if who is null then continue; end if;
    select coalesce(nullif(full_name, ''), nikki_name) into nm from public.staff_profiles where user_id = who;
    if k like 'leo:close:%' then
      select id into tid from public.staff_todo where source_key = k limit 1;
      if tid is not null then
        -- 締め依頼は leo_ensure_month_close_todos が題名を決める。ここでは触らない
        continue;
      end if;
    end if;
    select id into tid from public.staff_todo where source_key = k and status <> 'done' limit 1;
    if tid is null then
      insert into public.staff_todo (assignee, title, link, office, source_key, created_by, due, note)
      values (
        who,
        left(it->>'title', 300),
        nullif(it->>'link', ''),
        'レオ',
        k,
        auth.uid(),
        nullif(it->>'due', '')::date,
        left(nullif(it->>'note', ''), 1000)
      ) returning id into tid;
      act := '新規';
    else
      update public.staff_todo
        set title = left(it->>'title', 300),
            link = nullif(it->>'link', ''),
            due = coalesce(nullif(it->>'due', '')::date, due),
            note = case when nullif(it->>'note', '') is not null then left(it->>'note', 1000) else note end,
            updated_at = now()
        where id = tid;
      act := '更新';
    end if;
    res := res || jsonb_build_object('key', k, 'id', tid, 'assignee', who, 'name', nm, 'action', act);
  end loop;
  return res;
end
$$;
revoke all on function public.leo_publish_home_todos(jsonb) from public, anon;
grant execute on function public.leo_publish_home_todos(jsonb) to authenticated;
