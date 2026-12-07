-- 法定研修「ボットに頼む」欄。職員（編集権限のある人）が依頼を書く → insert トリガーで Grok Bot のルーチンへ Webhook（pg_net）。
-- 状態と返答はボットが service 権限で書き戻す。職員は insert と select だけ。
-- Webhook の URL と秘密は private_config（RLS有効・anon/authenticated は権限なし）にだけ置く。リポジトリには書かない。
--   ht_bot_webhook_url / ht_bot_webhook_secret
create extension if not exists pg_net;

create table if not exists public.ht_bot_requests (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  requester_email text not null default public.ht_email(),
  office_id text references public.ht_offices_t(id),
  request_text text not null,
  status text not null default '受付',
  reply_text text,
  updated_at timestamptz not null default now(),
  parent_id bigint references public.ht_bot_requests(id)
);
alter table public.ht_bot_requests drop constraint if exists ht_bot_requests_status_chk;
alter table public.ht_bot_requests add constraint ht_bot_requests_status_chk
  check (status in ('受付','対応中','完了','確認待ち','お断り','エラー'));
alter table public.ht_bot_requests drop constraint if exists ht_bot_requests_text_chk;
alter table public.ht_bot_requests add constraint ht_bot_requests_text_chk
  check (length(trim(request_text)) between 1 and 4000);
create index if not exists ht_bot_requests_created_idx on public.ht_bot_requests (created_at desc);
create index if not exists ht_bot_requests_parent_idx on public.ht_bot_requests (parent_id);

alter table public.ht_bot_requests enable row level security;
drop policy if exists ht_bot_req_r on public.ht_bot_requests;
create policy ht_bot_req_r on public.ht_bot_requests for select to authenticated
  using (public.ht_all() or requester_email = public.ht_email() or office_id = any(public.ht_offices()));
drop policy if exists ht_bot_req_i on public.ht_bot_requests;
create policy ht_bot_req_i on public.ht_bot_requests for insert to authenticated
  with check (
    requester_email = public.ht_email()
    and (public.ht_all() or coalesce(array_length(public.ht_edit_offices(), 1), 0) > 0)
    and (office_id is null or public.ht_all() or office_id = any(public.ht_edit_offices()))
  );
-- update / delete のポリシーは作らない（職員からは変えられない）

revoke all on public.ht_bot_requests from anon, authenticated;
grant select on public.ht_bot_requests to authenticated;
grant insert (office_id, request_text, parent_id) on public.ht_bot_requests to authenticated;
grant all on public.ht_bot_requests to service_role;

-- 依頼者はログイン中のメールに固定。状態は必ず「受付」から。parent_id は見られる依頼だけ。
create or replace function public.ht_bot_requests_bi() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if coalesce(public.ht_email(), '') <> '' then new.requester_email := public.ht_email(); end if;
  new.requester_email := lower(coalesce(new.requester_email, ''));
  new.status := '受付';
  new.reply_text := null;
  new.created_at := now();
  new.updated_at := now();
  new.request_text := trim(new.request_text);
  if new.parent_id is not null and not exists (
      select 1 from public.ht_bot_requests p where p.id = new.parent_id
        and (public.ht_all() or p.requester_email = public.ht_email() or p.office_id = any(public.ht_offices())
             or coalesce(public.ht_email(), '') = '')) then
    raise exception '元の依頼が見つかりません';
  end if;
  return new;
end $$;

create or replace function public.ht_bot_requests_bu() returns trigger language plpgsql set search_path=public as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists ht_bot_requests_bi on public.ht_bot_requests;
create trigger ht_bot_requests_bi before insert on public.ht_bot_requests for each row execute function public.ht_bot_requests_bi();
drop trigger if exists ht_bot_requests_bu on public.ht_bot_requests;
create trigger ht_bot_requests_bu before update on public.ht_bot_requests for each row execute function public.ht_bot_requests_bu();

-- Webhook（insert の瞬間に呼ぶ。ポーリングなし）
create or replace function public.ht_bot_requests_kick() returns trigger language plpgsql security definer set search_path=public, extensions as $$
declare u text; s text; hdrs jsonb; rid bigint;
begin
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
drop trigger if exists ht_bot_requests_kick on public.ht_bot_requests;
create trigger ht_bot_requests_kick after insert on public.ht_bot_requests for each row execute function public.ht_bot_requests_kick();

revoke all on function public.ht_bot_requests_bi() from public, anon, authenticated;
revoke all on function public.ht_bot_requests_kick() from public, anon, authenticated;

notify pgrst, 'reload schema';
