-- 番頭さん：雑談・愚痴はその場で返す（会長へ取り次がない）。仕事の返事は私への依頼へ。
-- 雑談の本文は会長が読めない。件数（人・月）だけ banto_chat_stats で出す。

alter table public.banto_msg drop constraint if exists banto_msg_kind_check;
alter table public.banto_msg add constraint banto_msg_kind_check
  check (kind in ('報告','連絡','相談','雑談'));

alter table public.banto_msg add column if not exists is_chat boolean not null default false;
alter table public.banto_msg add column if not exists staff_seen boolean not null default false;

drop policy if exists bm_sel on public.banto_msg;
create policy bm_sel on public.banto_msg for select to authenticated
  using (user_id = auth.uid() or (public.is_chair() and is_chat is not true));

drop policy if exists bm_upd_seen on public.banto_msg;
create policy bm_upd_seen on public.banto_msg for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant update (staff_seen) on public.banto_msg to authenticated;

-- 案内・返事の依頼が二重に出ないように
create unique index if not exists staff_todo_banto_key
  on public.staff_todo (source_key) where source_key like 'banto:%';

create or replace function public.banto_norm_name(p text) returns text
  language sql immutable set search_path = public as $$
  select replace(replace(coalesce(p, ''), '　', ''), ' ', '');
$$;

-- 休職中の宮本さん・共有アカウント・会長本人には、番頭からの依頼を出さない
create or replace function public.banto_todo_ok(p_user uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.staff_profiles p
    where p.user_id = p_user and p.active and p.is_chair is not true
      and public.banto_norm_name(p.full_name) <> '宮本幸子'
      and public.banto_norm_name(p.nikki_name) <> '宮本幸子'
      and public.banto_norm_name(p.full_name) <> '金斗雲共有'
      and public.banto_norm_name(p.nikki_name) <> '金斗雲共有'
  );
$$;

create or replace function public.banto_before() returns trigger
  language plpgsql set search_path = public as $$
begin
  if new.status = 'chair_replied' and old.status is distinct from 'chair_replied' then
    new.staff_seen := false;
  end if;
  return new;
end $$;

drop trigger if exists banto_before on public.banto_msg;
create trigger banto_before before update on public.banto_msg
  for each row execute function public.banto_before();

-- 仕事の自動回答・会長の返事が来たら、本人の「私への依頼」を1件出す（雑談・テストは出さない）
create or replace function public.banto_notify_staff() returns trigger
  language plpgsql security definer set search_path = public as $$
declare k text; t text; of text;
begin
  if new.is_chat then return new; end if;
  if new.body like '【テスト】%' then return new; end if;
  if not public.banto_todo_ok(new.user_id) then return new; end if;
  if new.status = 'answered' and old.status is distinct from new.status and coalesce(new.ai_answer, '') <> '' then
    k := 'banto:msg:' || new.id;
    t := '番頭さんから返事があります';
  elsif new.status = 'chair_replied' and old.status is distinct from new.status then
    k := 'banto:chair:' || new.id;
    t := '会長から返事があります';
  else
    return new;
  end if;
  if exists (select 1 from public.staff_todo s where s.source_key = k) then return new; end if;
  select p.office into of from public.staff_profiles p where p.user_id = new.user_id;
  insert into public.staff_todo (assignee, title, link, office, source_key, note)
    values (new.user_id, t, '#banto', of, k, '番頭さんの画面でも読めます。');
  return new;
end $$;

drop trigger if exists banto_notify_staff on public.banto_msg;
create trigger banto_notify_staff after update on public.banto_msg
  for each row execute function public.banto_notify_staff();

revoke all on function public.banto_kick() from public, anon, authenticated;
revoke all on function public.banto_notify_staff() from public, anon, authenticated;
revoke all on function public.banto_todo_ok(uuid) from public, anon, authenticated;
revoke all on function public.banto_before() from public, anon, authenticated;
revoke all on function public.banto_norm_name(text) from public, anon, authenticated;

-- 会長向け：雑談の件数だけ（本文は返さない）。テスト投稿は数に入れない
create or replace function public.banto_chat_stats()
  returns table(ym text, name text, n bigint)
  language sql stable security definer set search_path = public as $$
  select to_char(m.created_at at time zone 'Asia/Tokyo', 'YYYY-MM') as ym,
    coalesce(nullif(p.full_name, ''), nullif(p.nikki_name, ''), '（名前なし）') as name,
    count(*)::bigint
  from public.banto_msg m
  left join public.staff_profiles p on p.user_id = m.user_id
  where public.is_chair()
    and m.is_chat
    and m.body not like '【テスト】%'
  group by 1, 2
  order by 1 desc, 3 desc, 2;
$$;
revoke all on function public.banto_chat_stats() from public, anon;
grant execute on function public.banto_chat_stats() to authenticated;

-- 職員へ一度だけの案内（宮本幸子・金斗雲共有・会長は除く）
insert into public.staff_todo (assignee, title, link, office, source_key, note)
select p.user_id,
  '困ったこと・報告・ちょっとした雑談も、番頭さんに気軽にどうぞ',
  '#banto',
  p.office,
  'banto:guide:v1:' || p.user_id,
  'トップやレオのページの、出退勤打刻のすぐ下にも短い欄があります。仕事の返事は「私への依頼」にも届きます。雑談の返事は番頭さんの画面に出ます。'
from public.staff_profiles p
where p.active
  and public.banto_todo_ok(p.user_id)
  and not exists (
    select 1 from public.staff_todo t
    where t.source_key = 'banto:guide:v1:' || p.user_id
  );

-- もし通知トリガーが再作成されても、番頭の依頼はChatに出さない（いまトリガーは無効）
create or replace function public.trg_notify_todo() returns trigger language plpgsql security definer set search_path = public as $$
declare n text;
begin
  if new.source_key is not null and (new.source_key like 'leo:%' or new.source_key like 'ht:%' or new.source_key like 'dakoku:%' or new.source_key like 'banto:%') then
    return new;
  end if;
  select coalesce(nullif(full_name,''), nikki_name, '') into n from staff_profiles where user_id = new.assignee;
  perform notify_enqueue('all', '指示', '📌 ' || coalesce(nullif(n,''), 'ご担当') || 'さんに新しい指示があります。ポータルの「私への依頼」で確認してください。', 'https://rsaito-png.github.io/portal/#report', 'レオ');
  return new;
end $$;
-- トリガーは作らない（2026-11-16 齊藤さん指示のまま）
drop trigger if exists notify_todo on public.staff_todo;
