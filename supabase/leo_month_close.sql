-- レオ月初めの締め依頼（中村友香）。再実行可。
-- 中村さん：①日誌と実績の確定 ②実費請求 ③保護者の実績確認。
-- 上限管理・国保連・法定代理受領通知は齊藤さん。受給者証確認は出さない。
-- ①が済んだら齊藤さんへ引継ぎ（トリガー）。固定の職員IDは使わない。

create unique index if not exists staff_todo_leo_close_key
  on public.staff_todo (source_key)
  where source_key like 'leo:close:%';

create or replace function public.leo_staff_by_name(p_name text) returns uuid
language sql stable security definer set search_path = public as $$
  select p.user_id
  from public.staff_profiles p
  where p.active
    and (
      replace(replace(coalesce(p.full_name, ''), '　', ''), ' ', '')
        = replace(replace(coalesce(p_name, ''), '　', ''), ' ', '')
      or replace(replace(coalesce(p.nikki_name, ''), '　', ''), ' ', '')
        = replace(replace(coalesce(p_name, ''), '　', ''), ' ', '')
    )
  order by p.user_id
  limit 1
$$;
revoke all on function public.leo_staff_by_name(text) from public, anon;
grant execute on function public.leo_staff_by_name(text) to authenticated;

-- kakunin / close / jippi / jisseki は中村友香。handoff は会長。ほかは従来どおり児発管。
create or replace function public.leo_todo_assignee(p_kind text) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    case when p_kind in ('kakunin', 'close', 'jippi', 'jisseki') then
      public.leo_staff_by_name('中村友香')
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

create or replace function public.leo_close_in_window(p_day date) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  first date;
  start_d date;
begin
  if p_day is null then return false; end if;
  if extract(day from p_day) < 1 or extract(day from p_day) > 10 then return false; end if;
  first := date_trunc('month', p_day)::date;
  start_d := first;
  while extract(isodow from start_d) >= 6
     or exists (select 1 from public.jp_holidays h where h.d = start_d)
  loop
    start_d := start_d + 1;
    if start_d > first + 9 then return false; end if;
  end loop;
  return p_day >= start_d;
end
$$;
revoke all on function public.leo_close_in_window(date) from public, anon;
grant execute on function public.leo_close_in_window(date) to authenticated;

-- 前月分の締め依頼を、窓のあいだに1回だけ作る。済のものも作り直さない。
-- p_manual_url があれば、未完了の締め依頼のメモに手順書のリンクを書く／直す。
create or replace function public.leo_ensure_month_close_todos(p_day date default null, p_manual_url text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  d date;
  prev date;
  ym text;
  mon int;
  who uuid;
  v_note text;
  rec record;
  tid bigint;
  act text;
  res jsonb := '[]'::jsonb;
  items jsonb;
  it jsonb;
begin
  d := coalesce(p_day, (timezone('Asia/Tokyo', now()))::date);
  if not public.leo_close_in_window(d) then
    return jsonb_build_object('ok', true, 'window', false, 'day', d, 'items', res);
  end if;
  prev := (date_trunc('month', d) - interval '1 month')::date;
  ym := to_char(prev, 'YYYY-MM');
  mon := extract(month from prev)::int;
  who := public.leo_staff_by_name('中村友香');
  if who is null then who := public.leo_todo_assignee('close'); end if;
  if who is null then
    return jsonb_build_object('ok', false, 'error', 'assignee', 'day', d, 'items', res);
  end if;
  v_note := case
    when nullif(btrim(coalesce(p_manual_url, '')), '') is not null
      then '手順書：' || btrim(p_manual_url) || '　終わったら「済」を押してください。'
    else '終わったら「済」を押してください。'
  end;

  -- staff_todo_guard は can_manage() を見る。担当の付け替えだけ、この関数のあいだ外す（失敗しても必ず戻す）。
  execute 'alter table public.staff_todo disable trigger staff_todo_guard';
  begin

  -- 残っている月次の実績確認（leo:kakunin:YYYY-MM）は中村さんへ移す。前月分は締めのキーにまとめる。
  for rec in
    select t.id, t.source_key from public.staff_todo t
    where t.source_key like 'leo:kakunin:%' and t.status <> 'done'
  loop
    if rec.source_key = 'leo:kakunin:' || ym then
      if exists (select 1 from public.staff_todo s where s.source_key = 'leo:close:' || ym || ':kakunin') then
        update public.staff_todo
          set status = 'done',
              note = left(coalesce(nullif(staff_todo.note, '') || '／', '') || '月初めの締め依頼にまとめました', 1000),
              updated_at = now()
          where id = rec.id and status <> 'done';
        res := res || jsonb_build_object('key', rec.source_key, 'id', rec.id, 'action', '統合');
      else
        update public.staff_todo
          set assignee = who,
              source_key = 'leo:close:' || ym || ':kakunin',
              link = '#leo/kakunin',
              office = 'レオ',
              due = coalesce(due, make_date(extract(year from d)::int, extract(month from d)::int, 6)),
              note = case when nullif(btrim(coalesce(p_manual_url, '')), '') is not null then left(coalesce(staff_todo.note,'') || '　確認の一覧は #leo/jissekihyo も見る。', 1000) else staff_todo.note end,
              updated_at = now()
          where id = rec.id;
        res := res || jsonb_build_object('key', 'leo:close:' || ym || ':kakunin', 'id', rec.id, 'action', '移行');
      end if;
    else
      update public.staff_todo
        set assignee = who, updated_at = now()
        where id = rec.id and assignee is distinct from who;
      res := res || jsonb_build_object('key', rec.source_key, 'id', rec.id, 'action', '担当変更');
    end if;
  end loop;

  items := jsonb_build_array(
    jsonb_build_object(
      'key', 'leo:close:' || ym || ':nikki',
      'title', mon || '月分の実績に漏れがないか確かめる',
      'link', '#leo/jisseki',
      'due', make_date(extract(year from d)::int, extract(month from d)::int, 3)::text,
      'note', v_note || '　「実績記録」で前の月を出し、児童をひとりずつ見て、開始・終了と迎え・送りを確かめる。抜けは「この日の日誌」で直して「保存」する。欠席時対応と子育てサポートは「請求の印」で付ける。'
    ),
    jsonb_build_object(
      'key', 'leo:close:' || ym || ':kakunin',
      'title', mon || '月分の実績確認を保護者に送る',
      'link', '#leo/kakunin',
      'due', make_date(extract(year from d)::int, extract(month from d)::int, 5)::text,
      'note', v_note || '　確認の一覧は #leo/jissekihyo も見る。'
    ),
    jsonb_build_object(
      'key', 'leo:close:' || ym || ':jippi',
      'title', mon || '月分の実費を請求する（Squareのリンクと公式LINE）',
      'link', '#leo/jippi',
      'due', make_date(extract(year from d)::int, extract(month from d)::int, 10)::text,
      'note', v_note || '　利用料を入れてリンクを作り、文面を公式LINEで送る。入金は「この月の入金を取り込む」。'
    )
  );

  for it in select * from jsonb_array_elements(items) loop
    tid := null;
    select id into tid from public.staff_todo where source_key = it->>'key' limit 1;
    if tid is null then
      insert into public.staff_todo (assignee, title, link, office, source_key, due, note, status)
      values (
        who,
        left(it->>'title', 300),
        it->>'link',
        'レオ',
        it->>'key',
        (it->>'due')::date,
        left(it->>'note', 1000),
        'open'
      ) returning id into tid;
      act := '新規';
    else
      update public.staff_todo
        set title = case when status = 'done' then title else left(it->>'title', 300) end,
            link = case when status = 'done' then link else it->>'link' end,
            due = case when status = 'done' then due else (it->>'due')::date end,
            note = case
              when status = 'done' then staff_todo.note
              when nullif(btrim(coalesce(p_manual_url, '')), '') is not null then left(it->>'note', 1000)
              else coalesce(staff_todo.note, left(it->>'note', 1000))
            end,
            assignee = case when status = 'done' then assignee else who end,
            office = coalesce(office, 'レオ'),
            updated_at = now()
        where id = tid;
      act := '既存';
    end if;
    res := res || jsonb_build_object('key', it->>'key', 'id', tid, 'action', act, 'assignee', who);
  end loop;

  execute 'alter table public.staff_todo enable trigger staff_todo_guard';
  return jsonb_build_object('ok', true, 'window', true, 'day', d, 'ym', ym, 'items', res);
  exception when others then
    execute 'alter table public.staff_todo enable trigger staff_todo_guard';
    raise;
  end;
end
$$;
revoke all on function public.leo_ensure_month_close_todos(date, text) from public, anon;
-- 発行は leo_publish_home_todos と管理者からの直接実行だけ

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
begin
  if not public.can_leo_home_todo() then
    raise exception '管理者・児発管・事務・大老・監査奉行（安藤・加藤）だけが依頼を出せます';
  end if;
  closed := public.leo_ensure_month_close_todos((timezone('Asia/Tokyo', now()))::date, null);
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    k := it->>'key';
    if coalesce(k, '') !~ '^leo:' or coalesce(it->>'title', '') = '' then continue; end if;
    who := public.leo_todo_assignee(case when k like 'leo:close:%' then 'close' else it->>'kind' end);
    if who is null then continue; end if;
    select coalesce(nullif(full_name, ''), nikki_name) into nm from public.staff_profiles where user_id = who;
    if k like 'leo:close:%' then
      select id into tid from public.staff_todo where source_key = k limit 1;
      if tid is not null then
        update public.staff_todo
          set title = case when status = 'done' then title else left(it->>'title', 300) end,
              link = case when status = 'done' then link else coalesce(nullif(it->>'link', ''), link) end,
              due = case when status = 'done' then due else coalesce(nullif(it->>'due', '')::date, due) end,
              note = case when status = 'done' then note
                          when nullif(it->>'note', '') is not null then left(it->>'note', 1000)
                          else note end,
              updated_at = now()
          where id = tid;
        act := '更新';
        res := res || jsonb_build_object('key', k, 'id', tid, 'assignee', who, 'name', nm, 'action', act);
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

-- ①（nikki）が済んだら、齊藤さんへ引継ぎを1件だけ出す。メールやChatは出さない。
create or replace function public.staff_todo_leo_close_handoff() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ym text;
  mon int;
  k text;
  who uuid;
begin
  if tg_op <> 'UPDATE' then return new; end if;
  if new.status is not distinct from old.status or new.status <> 'done' then return new; end if;
  if new.source_key is null or new.source_key !~ '^leo:close:\d{4}-\d{2}:nikki$' then return new; end if;
  ym := split_part(new.source_key, ':', 3);
  mon := split_part(ym, '-', 2)::int;
  k := 'leo:close:' || ym || ':handoff';
  if exists (select 1 from public.staff_todo t where t.source_key = k) then return new; end if;
  who := public.leo_todo_assignee('handoff');
  if who is null then return new; end if;
  insert into public.staff_todo (assignee, title, link, office, source_key, due, note, status)
  values (
    who,
    mon || '月分の日誌・実績の確定が終わりました。上限管理を始められます。',
    '#leo/jogan',
    'レオ',
    k,
    (date_trunc('month', (ym || '-01')::date) + interval '1 month' + interval '5 days')::date,
    '中村友香さんの日誌・実績の確定が済みました。',
    'open'
  );
  return new;
end
$$;

drop trigger if exists staff_todo_leo_close_handoff on public.staff_todo;
create trigger staff_todo_leo_close_handoff
  after update of status on public.staff_todo
  for each row execute function public.staff_todo_leo_close_handoff();
