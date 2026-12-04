-- 請求CSVを会長の「私への依頼」へ渡す（2026-12-04）。
-- ポータルから国保連へは送らない。職員宛てのメールは出さない。再実行できる。

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('seikyu-csv', 'seikyu-csv', false, 2097152, array['text/csv','application/octet-stream','text/plain'])
on conflict (id) do nothing;

drop policy if exists seikyu_csv_ins on storage.objects;
create policy seikyu_csv_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'seikyu-csv' and (public.can_seikyu() or public.is_chair()));
drop policy if exists seikyu_csv_upd on storage.objects;
create policy seikyu_csv_upd on storage.objects for update to authenticated
  using (bucket_id = 'seikyu-csv' and (public.can_seikyu() or public.is_chair()))
  with check (bucket_id = 'seikyu-csv' and (public.can_seikyu() or public.is_chair()));
drop policy if exists seikyu_csv_sel on storage.objects;
create policy seikyu_csv_sel on storage.objects for select to authenticated
  using (bucket_id = 'seikyu-csv' and (public.can_seikyu() or public.is_chair()));

create table if not exists public.seikyu_pack (
  id bigint generated always as identity primary key,
  office text not null check (office in ('leo','chamu')),
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  files jsonb not null default '[]'::jsonb,
  sent_by uuid default auth.uid(),
  sent_at timestamptz not null default now(),
  unique (office, month)
);
alter table public.seikyu_pack enable row level security;
drop policy if exists seikyu_pack_rw on public.seikyu_pack;
create policy seikyu_pack_rw on public.seikyu_pack
  for all to authenticated
  using (public.can_seikyu() or public.is_chair())
  with check (public.can_seikyu() or public.is_chair());
revoke all on public.seikyu_pack from anon;
grant select, insert, update on public.seikyu_pack to authenticated;
grant usage, select on sequence public.seikyu_pack_id_seq to authenticated;

create or replace function public.seikyu_chair_id() returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select p.user_id from public.staff_profiles p where p.active and p.is_chair order by p.user_id limit 1),
    (select u.id from auth.users u where lower(u.email) = 'rsaito@psr-seishinkai.org' limit 1)
  );
$$;
revoke all on function public.seikyu_chair_id() from public, anon;
grant execute on function public.seikyu_chair_id() to authenticated;

-- 請求担当または事務・管理者が、会長宛てだけに依頼を出す（職員宛てには出さない）
create or replace function public.seikyu_send_to_chair(p_office text, p_month text, p_files jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  who uuid;
  tid bigint;
  due_d date;
  title_s text;
  link_s text;
  note_s text;
  names text;
  office_ja text;
begin
  if not (public.can_seikyu() or public.is_chair()) then
    raise exception '請求の担当だけが送れます';
  end if;
  if p_office not in ('leo','chamu') then raise exception '事業所が違います'; end if;
  if coalesce(p_month,'') !~ '^\d{4}-\d{2}$' then raise exception '月の形が違います'; end if;
  if jsonb_typeof(coalesce(p_files,'null'::jsonb)) is distinct from 'array' or jsonb_array_length(p_files) < 1 then
    raise exception 'ファイルがありません';
  end if;
  who := public.seikyu_chair_id();
  if who is null then raise exception '会長の宛先が分かりません'; end if;
  office_ja := case p_office when 'leo' then 'レオ' else '茶夢' end;
  due_d := (to_date(p_month || '-01', 'YYYY-MM-DD') + interval '1 month' + interval '9 days')::date;
  title_s := left(office_ja || '　' || substring(p_month from 6 for 2)::int || '月分の請求CSVが届きました', 300);
  link_s := '#seikyu/recv/' || p_office || '/' || p_month;
  select string_agg(x->>'name', '、') into names from jsonb_array_elements(p_files) x;
  note_s := left('ファイル：' || coalesce(names,'') || '　「私への依頼」のリンクから保存できます。国保連へは、中身を確かめてから会長が送ります。', 1000);

  insert into public.seikyu_pack (office, month, files, sent_by, sent_at)
  values (p_office, p_month, p_files, auth.uid(), now())
  on conflict (office, month) do update
    set files = excluded.files, sent_by = excluded.sent_by, sent_at = excluded.sent_at;

  execute 'alter table public.staff_todo disable trigger staff_todo_guard';
  begin
    select id into tid from public.staff_todo
      where source_key = 'seikyu:' || p_office || ':' || p_month and status <> 'done' limit 1;
    if tid is null then
      insert into public.staff_todo (assignee, title, status, due, note, link, office, source_key, created_by)
      values (who, title_s, 'open', due_d, note_s, link_s, office_ja, 'seikyu:' || p_office || ':' || p_month, auth.uid())
      returning id into tid;
    else
      update public.staff_todo
        set title = title_s, due = due_d, note = note_s, link = link_s, office = office_ja, updated_at = now()
        where id = tid;
    end if;
    execute 'alter table public.staff_todo enable trigger staff_todo_guard';
  exception when others then
    execute 'alter table public.staff_todo enable trigger staff_todo_guard';
    raise;
  end;

  return jsonb_build_object('ok', true, 'todo_id', tid, 'link', link_s, 'due', due_d);
end;
$$;
revoke all on function public.seikyu_send_to_chair(text, text, jsonb) from public, anon;
grant execute on function public.seikyu_send_to_chair(text, text, jsonb) to authenticated;
