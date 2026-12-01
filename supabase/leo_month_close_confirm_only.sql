-- 公式LINEの文は確認リンクだけ。支払いリンクはコピー時に作り、確認画面から払えるようにする
-- 手順2のメモを、送信・確認・支払いの状態表示に合わせる
-- 手順2のメモに「公式LINEを開く」を追記する
-- 手順2の依頼メモを、児童別ページの「コピー」1ボタンに合わせる
-- 手順2と3を統合：実績確認と実費の支払いリンクを1つの依頼（期限5日）にする。
-- ①漏れ確認（nikki・3日）はそのまま。③（jippi・10日）は作らず、未完了なら済にして残す（削除しない）。
-- source_key は leo:close:YYYY-MM:kakunin を継続。handoff トリガーは nikki の済のまま。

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

  -- 旧③（実費単独）は削除せず済にする。以後は作らない。
  for rec in
    select t.id, t.source_key from public.staff_todo t
    where t.source_key like 'leo:close:%:jippi' and t.status <> 'done'
  loop
    update public.staff_todo
      set status = 'done',
          note = left(coalesce(nullif(staff_todo.note, '') || '／', '') || '実績確認の依頼にまとめました（期限5日）。データは残しています。', 1000),
          updated_at = now()
      where id = rec.id and status <> 'done';
    res := res || jsonb_build_object('key', rec.source_key, 'id', rec.id, 'action', '統合済');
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
      'title', mon || '月分の実績確認と実費の支払いリンクを保護者に送る',
      'link', '#leo/kakunin',
      'due', make_date(extract(year from d)::int, extract(month from d)::int, 5)::text,
      'note', v_note || '　児童別の実績記録（#leo/jidobetsu）の一番下の「コピー」を押すと、確認リンクの入った文がコピーされ、「送りました（返事待ち）」になります。支払いリンクがまだなければ、そのときに作られるので、保護者は確認画面から支払えます。保護者が確認すると「確認済み・支払いまだ」、支払いも済むと「確認・支払い済み」です。実費がない子は「確認済み」までです。隣の「公式LINEを開く」から公式LINEに移り、貼って送ってください。'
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

-- いま出ている11月分を新しい2手順に揃える（jippi は削除せず済）
select public.leo_ensure_month_close_todos(
  date '2026-12-01',
  'https://rsaito-png.github.io/portal/docs/leo-close-manual.pdf'
);
