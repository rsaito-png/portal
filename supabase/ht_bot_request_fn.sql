-- 法定研修「Grok Botに頼む」（委員会タブ）用の増分。ht_bot_requests.sql の後に流す。冪等。
-- 依頼は Edge Function ht-bot-request（service_role）だけが入れる。Webhook も関数が送るので、DBトリガーの kick は via='edge' の行を飛ばす。
-- 頼める人＝全事業所の管理者（public.ht_all()：ht_access の office_id is null かつ can_edit）＋ ht_bot_allowed に入っている人。
alter table public.ht_bot_requests add column if not exists requested_by uuid;
alter table public.ht_bot_requests add column if not exists requester_name text;
alter table public.ht_bot_requests add column if not exists via text not null default 'db';

alter table public.ht_bot_requests drop constraint if exists ht_bot_requests_status_chk;
alter table public.ht_bot_requests add constraint ht_bot_requests_status_chk
  check (status in ('受付','送信待ち','対応中','完了','確認待ち','お断り','エラー'));
create index if not exists ht_bot_requests_by_idx on public.ht_bot_requests (requested_by, created_at desc);

-- 頼める人の名簿（データで持つ）。管理者はここに無くても頼める。
create table if not exists public.ht_bot_allowed (
  email text primary key check (email = lower(email)),
  note text,
  created_at timestamptz not null default now()
);
alter table public.ht_bot_allowed enable row level security;
drop policy if exists ht_bot_allowed_r on public.ht_bot_allowed;
create policy ht_bot_allowed_r on public.ht_bot_allowed for select to authenticated using (public.ht_all());
drop policy if exists ht_bot_allowed_w on public.ht_bot_allowed;
create policy ht_bot_allowed_w on public.ht_bot_allowed for all to authenticated using (public.ht_all()) with check (public.ht_all());
revoke all on public.ht_bot_allowed from anon, authenticated;
grant select, insert, update, delete on public.ht_bot_allowed to authenticated;
grant all on public.ht_bot_allowed to service_role;

-- 安藤 尚子さん（2026-12-15 会長了承）。メールは ht_staff から引く（ここに書かない）。
insert into public.ht_bot_allowed (email, note)
select lower(email), '安藤 尚子さん 委員会の取りまとめ（2026-12-15 会長了承）' from public.ht_staff where id = 'S0005' and coalesce(email,'') <> ''
on conflict (email) do nothing;

create or replace function public.ht_bot_can_ask() returns boolean language sql stable security definer set search_path=public as $$
  select public.ht_email() <> '' and (public.ht_all() or exists(select 1 from public.ht_bot_allowed where email = public.ht_email()))
$$;
revoke all on function public.ht_bot_can_ask() from public, anon;
grant execute on function public.ht_bot_can_ask() to authenticated;

-- 関数から入れた行（via='edge'）は関数が Webhook を送るので、DBトリガーでは送らない（二重送信を防ぐ）。
create or replace function public.ht_bot_requests_kick() returns trigger language plpgsql security definer set search_path=public, extensions as $$
declare u text; s text; hdrs jsonb; rid bigint;
begin
  if new.via = 'edge' then return new; end if;
  select v into u from private_config where k = 'ht_bot_webhook_url';
  select v into s from private_config where k = 'ht_bot_webhook_secret';
  if coalesce(trim(u), '') = '' then return new; end if;
  hdrs := jsonb_build_object('Content-Type', 'application/json');
  if coalesce(trim(s), '') <> '' then hdrs := hdrs || jsonb_build_object('Authorization', 'Bearer ' || s); end if;
  begin
    select net.http_post(url := u, headers := hdrs,
      body := jsonb_build_object('request_id', new.id, 'office_id', new.office_id, 'requester_email', new.requester_email),
      timeout_milliseconds := 10000) into rid;
  exception when others then null; end;
  return new;
end $$;
revoke all on function public.ht_bot_requests_kick() from public, anon, authenticated;

-- 職員が直接入れる行は via を変えられない（既存の insert 権限は office_id, request_text, parent_id だけのまま）。
notify pgrst, 'reload schema';
