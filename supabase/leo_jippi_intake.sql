-- レオ 実費画面「上限額管理結果を反映」（leo_jippi.js）。2026-12-11 齊藤さん承認。
-- ボタン → leo_jippi_intake_request() が依頼を1行積み、Webhook（pg_net）で上限管理botのルーチンを起動する。
-- ボットは rsaito@ に届いたその月の上限管理メール（他事業所の一覧表・結果票）を読み、下の bot 用関数で書き込み、
-- 最後に leo_jippi_intake_finish() で「完了」か「失敗」にする。画面は開いている間だけ状態を見に行き、完了したら利用料を入れる。
-- Webhook の URL と秘密は private_config（RLS有効・anon/authenticated は権限なし）にだけ置く。リポジトリには書かない。
--   leo_jippi_intake_webhook_url / leo_jippi_intake_webhook_secret
-- bot 用関数（leo_jippi_intake_start / _finish / leo_jx_bot_*）は職員には実行させない（service_role と postgres だけ）。
create extension if not exists pg_net;

create table if not exists public.leo_jippi_intake_req (
  id bigint generated always as identity primary key,
  ym text not null check (ym ~ '^\d{4}-\d{2}$'),
  is_test boolean not null default false,
  status text not null default '受付' check (status in ('受付', '処理中', '完了', '失敗')),
  requested_by uuid default auth.uid(),
  requested_by_name text,
  created_at timestamptz not null default now(),
  kicked boolean not null default false,          -- Webhook を呼べたか（URL 未設定なら false）
  started_at timestamptz,
  finished_at timestamptz,
  -- ボットが書く結果。形は routine_prompt.md：{ proxy:[{office,children:[..]}], received:[{child,kind,burden,change}], problems:[{child,reason}], mails:n }
  result jsonb,
  result_text text check (result_text is null or char_length(result_text) <= 4000),
  -- 画面が書く結果（結果票を作った人・利用料を入れた人など）。同じ依頼を2つの画面で二重に処理しないための印も兼ねる
  screen_claimed_at timestamptz,
  screen_result jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists leo_jippi_intake_req_ym on public.leo_jippi_intake_req (ym, created_at desc);

alter table public.leo_jippi_intake_req enable row level security;
drop policy if exists jx_req_staff on public.leo_jippi_intake_req;
create policy jx_req_staff on public.leo_jippi_intake_req for select to authenticated using (public.leo_jg_staff());
revoke all on public.leo_jippi_intake_req from anon, authenticated;
grant select on public.leo_jippi_intake_req to authenticated;
grant all on public.leo_jippi_intake_req to service_role;

create or replace function public.leo_jippi_intake_bu() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists leo_jippi_intake_bu on public.leo_jippi_intake_req;
create trigger leo_jippi_intake_bu before update on public.leo_jippi_intake_req for each row execute function public.leo_jippi_intake_bu();

-- ボタン。同じ月の依頼がまだ動いている（30分以内の受付・処理中）ならそれを返し、ボットを二重に起動しない
create or replace function public.leo_jippi_intake_request(p_ym text, p_is_test boolean default false)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare r public.leo_jippi_intake_req; u text; s text; hdrs jsonb; v_name text; ok boolean := false;
begin
  if not public.leo_jg_staff() then raise exception '会長・レオの管理者・請求担当のみ'; end if;
  if p_ym is null or p_ym !~ '^\d{4}-\d{2}$' then raise exception '月の形が違います'; end if;
  perform pg_advisory_xact_lock(hashtext('leo_jippi_intake:' || p_ym));
  select * into r from public.leo_jippi_intake_req
   where ym = p_ym and is_test = coalesce(p_is_test, false) and status in ('受付', '処理中') and created_at > now() - interval '30 minutes'
   order by id desc limit 1;
  if r.id is not null then return jsonb_build_object('id', r.id, 'kicked', r.kicked, 'reused', true); end if;
  select coalesce(full_name, nikki_name) into v_name from public.staff_profiles where user_id = auth.uid();
  insert into public.leo_jippi_intake_req (ym, is_test, requested_by_name) values (p_ym, coalesce(p_is_test, false), v_name) returning * into r;
  select v into u from public.private_config where k = 'leo_jippi_intake_webhook_url';
  select v into s from public.private_config where k = 'leo_jippi_intake_webhook_secret';
  if coalesce(trim(u), '') <> '' then
    hdrs := jsonb_build_object('Content-Type', 'application/json');
    if coalesce(trim(s), '') <> '' then hdrs := hdrs || jsonb_build_object('Authorization', 'Bearer ' || s); end if;
    begin
      perform net.http_post(url := u, headers := hdrs,
        body := jsonb_build_object('event', 'leo_jippi_intake', 'request_id', r.id, 'ym', r.ym, 'is_test', r.is_test),
        timeout_milliseconds := 10000);
      ok := true;
    exception when others then ok := false; end;
  end if;
  if ok then
    update public.leo_jippi_intake_req set kicked = true where id = r.id;
  else
    update public.leo_jippi_intake_req set status = '失敗', finished_at = now(),
      result_text = '上限管理botの受け口がまだ設定されていないため、メールは読んでいません。' where id = r.id;
  end if;
  return jsonb_build_object('id', r.id, 'kicked', ok, 'reused', false);
end $$;
revoke all on function public.leo_jippi_intake_request(text, boolean) from public, anon;
grant execute on function public.leo_jippi_intake_request(text, boolean) to authenticated;

-- 画面：完了した依頼の後処理を始める印（最初の1回だけ true）と、後処理の結果
create or replace function public.leo_jippi_intake_claim(p_id bigint)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.leo_jg_staff() then raise exception '会長・レオの管理者・請求担当のみ'; end if;
  update public.leo_jippi_intake_req set screen_claimed_at = now()
   where id = p_id and status in ('完了', '失敗') and screen_claimed_at is null;
  return found;
end $$;
revoke all on function public.leo_jippi_intake_claim(bigint) from public, anon;
grant execute on function public.leo_jippi_intake_claim(bigint) to authenticated;

create or replace function public.leo_jippi_intake_screen_done(p_id bigint, p_result jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.leo_jg_staff() then raise exception '会長・レオの管理者・請求担当のみ'; end if;
  if p_result is null or jsonb_typeof(p_result) <> 'object' or length(p_result::text) > 20000 then raise exception '結果の形が違います'; end if;
  update public.leo_jippi_intake_req set screen_result = p_result where id = p_id and screen_claimed_at is not null;
end $$;
revoke all on function public.leo_jippi_intake_screen_done(bigint, jsonb) from public, anon;
grant execute on function public.leo_jippi_intake_screen_done(bigint, jsonb) to authenticated;

-- ===== ここから bot 用（service_role / postgres だけ） =====
-- 起動したボットが最初に呼ぶ。受付→処理中。依頼の中身（月・テストか）を返す
create or replace function public.leo_jippi_intake_start(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.leo_jippi_intake_req;
begin
  update public.leo_jippi_intake_req set status = '処理中', started_at = now() where id = p_id and status in ('受付', '処理中') returning * into r;
  if r.id is null then raise exception 'この依頼はもう終わっているか、ありません（id=%）', p_id; end if;
  return jsonb_build_object('id', r.id, 'ym', r.ym, 'is_test', r.is_test, 'requested_by_name', r.requested_by_name);
end $$;

-- 最後に呼ぶ。p_status は 完了 か 失敗。p_result は {proxy, received, problems, mails}
create or replace function public.leo_jippi_intake_finish(p_id bigint, p_status text, p_result jsonb, p_text text)
returns text language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('完了', '失敗') then raise exception '状態は 完了 か 失敗 です'; end if;
  update public.leo_jippi_intake_req set status = p_status, finished_at = now(), result = p_result, result_text = left(p_text, 4000)
   where id = p_id and status in ('受付', '処理中');
  if not found then raise exception 'この依頼はもう終わっているか、ありません（id=%）', p_id; end if;
  return p_status;
end $$;

-- 処理中の本番依頼か確かめる（テストの依頼なら false＝本番の表には書かない）
create or replace function public.leo_jx_bot_live(p_id bigint, p_ym text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare r public.leo_jippi_intake_req;
begin
  select * into r from public.leo_jippi_intake_req where id = p_id;
  if r.id is null or r.status <> '処理中' then raise exception '処理中の依頼ではありません（id=%）', p_id; end if;
  if r.ym <> p_ym then raise exception '依頼の月（%）と違います', r.ym; end if;
  return not r.is_test;
end $$;

-- レオが管理する子：他事業所の一覧表（総費用額）を代理入力（leo_jg_proxy_submit と同じ。最新の版と同じ金額なら積まない）
-- p_rows: [{"oc_id": 5, "total_yen": 60999}, ...]
create or replace function public.leo_jx_bot_proxy_submit(p_id bigint, p_ym text, p_office_id bigint, p_service_kind text, p_rows jsonb, p_note text)
returns text language plpgsql security definer set search_path = public as $$
declare v int; sid bigint; r jsonb; oc public.leo_jg_office_child; last_id bigint; same boolean;
begin
  if not public.leo_jx_bot_live(p_id, p_ym) then return 'test（書き込みなし）'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception '金額がありません'; end if;
  perform pg_advisory_xact_lock(hashtext('leo_jg_sub:' || p_ym || ':' || p_office_id));
  select id into last_id from public.leo_jg_sub where ym = p_ym and office_id = p_office_id order by version desc limit 1;
  if last_id is not null then
    select (select count(*) from public.leo_jg_sub_row where sub_id = last_id) = jsonb_array_length(p_rows)
       and not exists (select 1 from jsonb_array_elements(p_rows) e
                        where not exists (select 1 from public.leo_jg_sub_row w where w.sub_id = last_id
                                            and w.oc_id = (e->>'oc_id')::bigint and w.total_yen = (e->>'total_yen')::int))
      into same;
    if same then return 'same（同じ金額が入っています）'; end if;
  end if;
  select coalesce(max(version), 0) + 1 into v from public.leo_jg_sub where ym = p_ym and office_id = p_office_id;
  insert into public.leo_jg_sub (link_id, ym, office_id, version, service_kind, contact, source, received_note, entered_by)
  values (null, p_ym, p_office_id, v, coalesce(nullif(p_service_kind, ''), '放課後等デイサービス'), 'レオが代理入力（メール受領・上限管理bot）', 'leo_proxy_mail', left(p_note, 300), null)
  returning id into sid;
  for r in select * from jsonb_array_elements(p_rows) loop
    select * into oc from public.leo_jg_office_child where id = (r->>'oc_id')::bigint and office_id = p_office_id and active;
    if oc.id is null then raise exception 'この事業所の児童ではありません（oc_id=%）', r->>'oc_id'; end if;
    insert into public.leo_jg_sub_row (sub_id, oc_id, child, total_yen) values (sid, oc.id, oc.child, (r->>'total_yen')::int);
  end loop;
  return 'new（第' || v || '版）';
end $$;

-- 他の事業所が管理する子：届いた結果票の 結果【番号】 と レオの負担額（leo_jgs_receive と同じ）
create or replace function public.leo_jx_bot_receive(p_id bigint, p_ym text, p_child text, p_result_kind int, p_leo_burden int, p_note text)
returns text language plpgsql security definer set search_path = public as $$
declare old public.leo_jg_kanri_month;
begin
  if not public.leo_jx_bot_live(p_id, p_ym) then return 'test（書き込みなし）'; end if;
  if p_result_kind not in (1, 2, 3) then raise exception '管理結果は1・2・3のどれかです'; end if;
  if p_leo_burden is null or p_leo_burden < 0 then raise exception 'レオの負担額を入れてください'; end if;
  if not exists (select 1 from public.leo_jg_kanri where child = p_child) then raise exception '上限管理の一覧にない児童です'; end if;
  select * into old from public.leo_jg_kanri_month where ym = p_ym and child = p_child;
  if old.ym is not null and old.result_kind = p_result_kind and old.leo_burden = p_leo_burden then return 'same（同じ内容が入っています）'; end if;
  insert into public.leo_jg_kanri_month (ym, child, result_kind, status, note, leo_burden, received_at)
  values (p_ym, p_child, p_result_kind, '結果票受領（管理結果【' || p_result_kind || '】）', nullif(btrim(coalesce(p_note, '')), ''), p_leo_burden, now())
  on conflict (ym, child) do update set result_kind = excluded.result_kind, status = excluded.status,
    note = coalesce(excluded.note, leo_jg_kanri_month.note), leo_burden = excluded.leo_burden, received_at = excluded.received_at;
  if old.ym is not null and old.leo_burden is not null then return 'changed（' || old.leo_burden || '円→' || p_leo_burden || '円）'; end if;
  return 'new';
end $$;

revoke all on function public.leo_jippi_intake_start(bigint) from public, anon, authenticated;
revoke all on function public.leo_jippi_intake_finish(bigint, text, jsonb, text) from public, anon, authenticated;
revoke all on function public.leo_jx_bot_live(bigint, text) from public, anon, authenticated;
revoke all on function public.leo_jx_bot_proxy_submit(bigint, text, bigint, text, jsonb, text) from public, anon, authenticated;
revoke all on function public.leo_jx_bot_receive(bigint, text, text, int, int, text) from public, anon, authenticated;
grant execute on function public.leo_jippi_intake_start(bigint) to service_role;
grant execute on function public.leo_jippi_intake_finish(bigint, text, jsonb, text) to service_role;
grant execute on function public.leo_jx_bot_live(bigint, text) to service_role;
grant execute on function public.leo_jx_bot_proxy_submit(bigint, text, bigint, text, jsonb, text) to service_role;
grant execute on function public.leo_jx_bot_receive(bigint, text, text, int, int, text) to service_role;
revoke all on function public.leo_jippi_intake_bu() from public, anon, authenticated;

notify pgrst, 'reload schema';
