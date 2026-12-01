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


-- 既存の未完了依頼の題名・期限・メモを今の内容に揃える
alter table public.staff_todo disable trigger staff_todo_guard;
update public.staff_todo
  set title = '11月分の実績に漏れがないか確かめる',
      note = '手順書：https://rsaito-png.github.io/portal/docs/leo-close-manual.pdf　終わったら「済」を押してください。　「実績記録」で前の月を出し、児童をひとりずつ見て、開始・終了と迎え・送りを確かめる。抜けは「この日の日誌」で直して「保存」する。欠席時対応と子育てサポートは「請求の印」で付ける。',
      updated_at = now()
  where source_key = 'leo:close:2026-11:nikki' and status is distinct from 'done';
update public.staff_todo
  set due = date '2026-12-05',
      note = '手順書：https://rsaito-png.github.io/portal/docs/leo-close-manual.pdf　終わったら「済」を押してください。　確認の一覧は #leo/jissekihyo も見る。',
      updated_at = now()
  where source_key = 'leo:close:2026-11:kakunin' and status is distinct from 'done';
alter table public.staff_todo enable trigger staff_todo_guard;
