-- 保護者への確認は実績だけ。利用料・実費の請求は上限管理のあと（③）に戻す。
-- ① nikki 3日、② kakunin 5日、③ jippi 10日。既存の :jippi は削除せず、未完了に戻す。
-- 自動生成は再び3件。handoff トリガーは nikki の済のまま。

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

  execute 'alter table public.staff_todo disable trigger staff_todo_guard';
  begin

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
              due = coalesce(due, make_date(extract(year from d)::int, extract(month from d)::int, 5)),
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
      'link', '#leo/check',
      'due', make_date(extract(year from d)::int, extract(month from d)::int, 3)::text,
      'note', v_note || '　自分の実績記録の表（#leo/jidobetsu）を仕上げたら、「月末チェック」を開いて要修正が0件か見ます。0件なら「済」です。'
    ),
    jsonb_build_object(
      'key', 'leo:close:' || ym || ':kakunin',
      'title', mon || '月分の実績確認を保護者に送る',
      'link', '#leo/kakunin',
      'due', make_date(extract(year from d)::int, extract(month from d)::int, 5)::text,
      'note', v_note || '　児童別の実績記録（#leo/jidobetsu）の一番下の「コピー」を押すと、実績確認の文がコピーされ、「送りました（返事待ち）」になります。保護者が確認すると「確認済み」です。隣の「公式LINEを開く」から公式LINEに移り、貼って送ってください。お昼代・おやつ代は確認画面に出ます。利用料の請求は、上限管理のあとの別の依頼です。'
    ),
    jsonb_build_object(
      'key', 'leo:close:' || ym || ':jippi',
      'title', mon || '月分の実費を請求する（Squareのリンクと公式LINE）',
      'link', '#leo/jippi',
      'due', make_date(extract(year from d)::int, extract(month from d)::int, 10)::text,
      'note', v_note || '　齊藤さんの上限管理が終わってから送る。利用料実費請求（#leo/jippi）でリンクを作り、文面を公式LINEで送る。入金は「この月の入金を取り込む」。'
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
              else left(it->>'note', 1000)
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

