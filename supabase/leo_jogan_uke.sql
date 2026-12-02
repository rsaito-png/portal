-- 上限管理 受付所（2026-12-02 齊藤さん承認）
-- レオが上限額管理事業所のときだけ使う。他事業所はログインなしの専用リンク（事業所ごと・月ごと・期限付き）で
-- 総費用額を入れ、レオからの管理結果を受け取る。レオから実績を報告する側（他社が管理）はこれまでどおりメールで、ここでは扱わない。
-- 匿名（anon）はテーブルを直接読めない。トークン＋事業所番号を確かめる security definer の関数だけを通す。
-- 知らせはポータルの「私への依頼」（staff_todo）だけ。メール・LINE・Chat は送らない。定期巡回なし（関数の中で即時に出す）。

-- 見られる人：会長・事務・レオの管理者／児発管
create or replace function public.leo_jg_staff() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce(public.can_manage_for('レオ') or public.is_chair(), false) $$;
grant execute on function public.leo_jg_staff() to authenticated;

-- 相手事業所（レオが管理する児童を一緒に使っている事業所）
create table if not exists public.leo_jg_office (
  id bigserial primary key,
  office_no text check (office_no is null or office_no ~ '^\d{10}$'),
  name text not null check (char_length(name) between 1 and 200),
  service_kind text not null default '放課後等デイサービス' check (char_length(service_kind) <= 50),
  contact_name text check (contact_name is null or char_length(contact_name) <= 100),
  contact_email text check (contact_email is null or contact_email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  active boolean not null default true,
  is_test boolean not null default false,
  sort_no int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists leo_jg_office_no_key on public.leo_jg_office (office_no) where office_no is not null and not is_test;

-- 事業所ごとの対象児童（レオの台帳 leo_children.name と結ぶ）。test_* は見本用事業所（is_test）だけで使う架空の値
create table if not exists public.leo_jg_office_child (
  id bigserial primary key,
  office_id bigint not null references public.leo_jg_office (id) on delete cascade,
  child text not null check (char_length(child) between 1 and 100),
  active boolean not null default true,
  sort_no int not null default 0,
  test_jukyusha_no text check (test_jukyusha_no is null or test_jukyusha_no ~ '^\d{10}$'),
  test_cap int check (test_cap is null or test_cap between 0 and 100000),
  test_mushouka boolean,
  created_at timestamptz not null default now(),
  unique (office_id, child)
);

-- 専用リンク（月ごと）。作り直すと同じ月・同じ事業所の古いリンクは revoked_at が入って使えなくなる
create table if not exists public.leo_jg_link (
  id bigserial primary key,
  ym text not null check (ym ~ '^\d{4}-\d{2}$'),
  office_id bigint not null references public.leo_jg_office (id) on delete cascade,
  token text not null unique check (char_length(token) >= 40),
  deadline date not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  fail_count int not null default 0,
  opened_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists leo_jg_link_ym on public.leo_jg_link (ym, office_id);

-- 先方の入力（送るたびに新しい版。上書きしない）
create table if not exists public.leo_jg_sub (
  id bigserial primary key,
  link_id bigint not null references public.leo_jg_link (id),
  ym text not null,
  office_id bigint not null references public.leo_jg_office (id) on delete cascade,
  version int not null,
  service_kind text not null,
  contact text not null check (char_length(contact) between 1 and 300),
  submitted_at timestamptz not null default now(),
  unique (ym, office_id, version)
);
create table if not exists public.leo_jg_sub_row (
  sub_id bigint not null references public.leo_jg_sub (id) on delete cascade,
  oc_id bigint not null references public.leo_jg_office_child (id) on delete cascade,
  child text not null,
  total_yen int check (total_yen is null or total_yen between 0 and 99999999),
  num_wrong boolean not null default false,
  primary key (sub_id, oc_id)
);

-- 「番号が違う」の知らせ。resolved_at が入るまで、その児童・その事業所の金額は計算に使わない
create table if not exists public.leo_jg_numflag (
  id bigserial primary key,
  ym text not null,
  office_id bigint not null references public.leo_jg_office (id) on delete cascade,
  oc_id bigint not null references public.leo_jg_office_child (id) on delete cascade,
  child text not null,
  note text check (note is null or char_length(note) <= 300),
  link_id bigint references public.leo_jg_link (id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid,
  resolve_note text check (resolve_note is null or char_length(resolve_note) <= 300)
);

-- レオが返す管理結果（児童ごと・版ごと。上書きしない）。sheet は結果票の中身（社内メモは入れない）
create table if not exists public.leo_jg_result (
  id bigserial primary key,
  ym text not null check (ym ~ '^\d{4}-\d{2}$'),
  child text not null,
  version int not null,
  result_kind int not null check (result_kind between 1 and 3),
  cap int not null,
  leo_total int not null,
  leo_source text not null check (leo_source in ('auto','manual')),
  lines jsonb not null,
  sheet jsonb not null,
  is_test boolean not null default false,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (ym, child, version)
);

alter table public.leo_jg_office enable row level security;
alter table public.leo_jg_office_child enable row level security;
alter table public.leo_jg_link enable row level security;
alter table public.leo_jg_sub enable row level security;
alter table public.leo_jg_sub_row enable row level security;
alter table public.leo_jg_numflag enable row level security;
alter table public.leo_jg_result enable row level security;
revoke all on public.leo_jg_office, public.leo_jg_office_child, public.leo_jg_link, public.leo_jg_sub, public.leo_jg_sub_row, public.leo_jg_numflag, public.leo_jg_result from anon;
drop policy if exists jg_office_staff on public.leo_jg_office;
create policy jg_office_staff on public.leo_jg_office for all to authenticated using (public.leo_jg_staff()) with check (public.leo_jg_staff());
drop policy if exists jg_oc_staff on public.leo_jg_office_child;
create policy jg_oc_staff on public.leo_jg_office_child for all to authenticated using (public.leo_jg_staff()) with check (public.leo_jg_staff());
drop policy if exists jg_link_staff on public.leo_jg_link;
create policy jg_link_staff on public.leo_jg_link for select to authenticated using (public.leo_jg_staff());
drop policy if exists jg_sub_staff on public.leo_jg_sub;
create policy jg_sub_staff on public.leo_jg_sub for select to authenticated using (public.leo_jg_staff());
drop policy if exists jg_subrow_staff on public.leo_jg_sub_row;
create policy jg_subrow_staff on public.leo_jg_sub_row for select to authenticated using (public.leo_jg_staff());
drop policy if exists jg_flag_staff on public.leo_jg_numflag;
create policy jg_flag_staff on public.leo_jg_numflag for select to authenticated using (public.leo_jg_staff());
drop policy if exists jg_result_staff on public.leo_jg_result;
create policy jg_result_staff on public.leo_jg_result for select to authenticated using (public.leo_jg_staff());
grant select, insert, update, delete on public.leo_jg_office, public.leo_jg_office_child to authenticated;
grant select on public.leo_jg_link, public.leo_jg_sub, public.leo_jg_sub_row, public.leo_jg_numflag, public.leo_jg_result to authenticated;
grant usage, select on sequence public.leo_jg_office_id_seq, public.leo_jg_office_child_id_seq to authenticated;

-- 受給者証番号（見本用事業所だけ架空の値）
create or replace function public.leo_jg_jno(p_oc public.leo_jg_office_child, p_test boolean) returns text
language sql stable security definer set search_path = public as $$
  select case when p_test then p_oc.test_jukyusha_no else (select c.jukyusha_no from public.leo_children c where c.name = p_oc.child) end
$$;
revoke all on function public.leo_jg_jno(public.leo_jg_office_child, boolean) from public, anon;

-- 知らせ（私への依頼）。会長（いなければ rsaito@）へ。同じ内容の未完了があれば出さない
create or replace function public.leo_jg_todo(p_key text, p_title text) returns void
language plpgsql security definer set search_path = public as $$
declare who uuid := public.dakoku_todo_assignee();
begin
  if who is null then return; end if;
  if exists (select 1 from public.staff_todo t where t.source_key = p_key and t.status <> 'done') then return; end if;
  insert into public.staff_todo (assignee, title, link, office, source_key, created_by)
  values (who, left(p_title, 300), '#leo/jogan_uke', 'レオ', p_key, null);
end $$;
revoke all on function public.leo_jg_todo(text, text) from public, anon, authenticated;

-- リンクを確かめる（内部用）。だめなら null。事業所番号の打ち間違いは10回で止める
create or replace function public.leo_jg_check(p_token text, p_office_no text) returns public.leo_jg_link
language plpgsql security definer set search_path = public as $$
declare l public.leo_jg_link; o public.leo_jg_office;
begin
  select * into l from public.leo_jg_link where token = coalesce(p_token, '');
  if not found or l.revoked_at is not null or now() > l.expires_at or l.fail_count >= 10 then return null; end if;
  select * into o from public.leo_jg_office where id = l.office_id;
  if o.office_no is null or regexp_replace(translate(coalesce(p_office_no, ''), '０１２３４５６７８９', '0123456789'), '[^0-9]', '', 'g') <> o.office_no then
    update public.leo_jg_link set fail_count = fail_count + 1 where id = l.id;
    return null;
  end if;
  return l;
end $$;
revoke all on function public.leo_jg_check(text, text) from public, anon, authenticated;

-- 先方の画面：リンクを開いて事業所番号が合えば、その事業所の分だけ返す（受給者証番号は下4桁、名前は出さない）
create or replace function public.leo_jg_open(p_token text, p_office_no text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l public.leo_jg_link; o public.leo_jg_office; rows jsonb; subs jsonb; res jsonb; flags jsonb; prev_ym text;
begin
  l := public.leo_jg_check(p_token, p_office_no);
  if l.id is null then return jsonb_build_object('ok', false); end if;
  update public.leo_jg_link set opened_at = coalesce(opened_at, now()), fail_count = 0 where id = l.id;
  select * into o from public.leo_jg_office where id = l.office_id;
  prev_ym := to_char((l.ym || '-01')::date - interval '1 month', 'YYYY-MM');
  select coalesce(jsonb_agg(jsonb_build_object(
      'key', oc.id,
      'last4', right(coalesce(public.leo_jg_jno(oc, o.is_test), ''), 4),
      'prev_total', (select r.total_yen from public.leo_jg_sub s join public.leo_jg_sub_row r on r.sub_id = s.id
                      where s.office_id = o.id and s.ym = prev_ym and r.oc_id = oc.id order by s.version desc limit 1),
      'flag_open', exists (select 1 from public.leo_jg_numflag f where f.oc_id = oc.id and f.ym = l.ym and f.resolved_at is null)
    ) order by oc.sort_no, oc.id), '[]'::jsonb) into rows
  from public.leo_jg_office_child oc where oc.office_id = o.id and oc.active;
  select coalesce(jsonb_agg(jsonb_build_object('version', s.version, 'at', s.submitted_at, 'service_kind', s.service_kind, 'contact', s.contact,
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('key', r.oc_id, 'total_yen', r.total_yen, 'num_wrong', r.num_wrong)), '[]'::jsonb) from public.leo_jg_sub_row r where r.sub_id = s.id)
    ) order by s.version), '[]'::jsonb) into subs
  from public.leo_jg_sub s where s.ym = l.ym and s.office_id = o.id;
  -- 結果：その事業所の児童の分だけ。行（lines）はほかの事業所の名前・金額も載る正式な結果票なので、
  -- 結果票そのもの（sheet）は事業所番号を確かめた先方にだけ渡す
  select coalesce(jsonb_agg(jsonb_build_object('key', oc.id, 'last4', right(coalesce(public.leo_jg_jno(oc, o.is_test), ''), 4),
      'version', x.version, 'at', x.created_at, 'result_kind', x.result_kind,
      'after_yen', (select (ln->>'after')::int from jsonb_array_elements(x.lines) ln where ln->>'office_id' = o.id::text limit 1),
      'sheet', x.sheet) order by oc.sort_no, x.version), '[]'::jsonb) into res
  from public.leo_jg_office_child oc join public.leo_jg_result x on x.child = oc.child and x.ym = l.ym and x.is_test = o.is_test
  where oc.office_id = o.id and oc.active
    and exists (select 1 from jsonb_array_elements(x.lines) ln where ln->>'office_id' = o.id::text);
  return jsonb_build_object('ok', true, 'ym', l.ym, 'office_name', o.name, 'office_no', o.office_no, 'service_kind', o.service_kind,
    'deadline', l.deadline, 'expires_at', l.expires_at, 'rows', rows, 'subs', subs, 'results', res, 'is_test', o.is_test,
    'contact_leo', 'rsaito@psr-seishinkai.org');
end $$;
revoke all on function public.leo_jg_open(text, text) from public;
grant execute on function public.leo_jg_open(text, text) to anon, authenticated;

-- 先方が送る（新しい版を作る）。p_rows = [{key, total_yen}]。1割の欄はない
create or replace function public.leo_jg_submit(p_token text, p_office_no text, p_service_kind text, p_contact text, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l public.leo_jg_link; o public.leo_jg_office; v int; sid bigint; r jsonb; oc public.leo_jg_office_child; t int; n int := 0;
begin
  l := public.leo_jg_check(p_token, p_office_no);
  if l.id is null then return jsonb_build_object('ok', false, 'reason', 'link'); end if;
  if coalesce(trim(p_contact), '') = '' then return jsonb_build_object('ok', false, 'reason', 'contact'); end if;
  if coalesce(trim(p_service_kind), '') = '' or char_length(p_service_kind) > 50 then return jsonb_build_object('ok', false, 'reason', 'kind'); end if;
  if jsonb_typeof(p_rows) <> 'array' then return jsonb_build_object('ok', false, 'reason', 'rows'); end if;
  select * into o from public.leo_jg_office where id = l.office_id;
  perform pg_advisory_xact_lock(hashtext('leo_jg_sub:' || l.ym || ':' || o.id));
  select coalesce(max(version), 0) + 1 into v from public.leo_jg_sub where ym = l.ym and office_id = o.id;
  insert into public.leo_jg_sub (link_id, ym, office_id, version, service_kind, contact)
  values (l.id, l.ym, o.id, v, trim(p_service_kind), left(trim(p_contact), 300)) returning id into sid;
  for oc in select * from public.leo_jg_office_child where office_id = o.id and active loop
    select x into r from jsonb_array_elements(p_rows) x where x->>'key' = oc.id::text limit 1;
    t := null;
    if r is not null and coalesce(r->>'total_yen', '') ~ '^\d{1,8}$' then t := (r->>'total_yen')::int; end if;
    insert into public.leo_jg_sub_row (sub_id, oc_id, child, total_yen, num_wrong)
    values (sid, oc.id, oc.child, t, exists (select 1 from public.leo_jg_numflag f where f.oc_id = oc.id and f.ym = l.ym and f.resolved_at is null));
    if t is not null then n := n + 1; end if;
  end loop;
  perform public.leo_jg_todo('jgu:sub:' || l.ym || ':' || o.id || ':' || v,
    case when o.is_test then '【テスト】' else '' end || '上限管理：' || o.name || 'から' || split_part(l.ym, '-', 2)::int || '月分の総費用額が届きました（第' || v || '版・' || n || '人）');
  return jsonb_build_object('ok', true, 'version', v, 'filled', n);
end $$;
revoke all on function public.leo_jg_submit(text, text, text, text, jsonb) from public;
grant execute on function public.leo_jg_submit(text, text, text, text, jsonb) to anon, authenticated;

-- 先方が「番号が違う」を押す
create or replace function public.leo_jg_flag(p_token text, p_office_no text, p_key bigint, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l public.leo_jg_link; o public.leo_jg_office; oc public.leo_jg_office_child; fid bigint;
begin
  l := public.leo_jg_check(p_token, p_office_no);
  if l.id is null then return jsonb_build_object('ok', false, 'reason', 'link'); end if;
  select * into oc from public.leo_jg_office_child where id = p_key and office_id = l.office_id and active;
  if not found then return jsonb_build_object('ok', false, 'reason', 'row'); end if;
  select * into o from public.leo_jg_office where id = l.office_id;
  select id into fid from public.leo_jg_numflag where oc_id = oc.id and ym = l.ym and resolved_at is null limit 1;
  if fid is null then
    insert into public.leo_jg_numflag (ym, office_id, oc_id, child, note, link_id)
    values (l.ym, o.id, oc.id, oc.child, nullif(left(trim(coalesce(p_note, '')), 300), ''), l.id) returning id into fid;
    perform public.leo_jg_todo('jgu:flag:' || fid,
      case when o.is_test then '【テスト】' else '' end || '上限管理：' || o.name || 'から「受給者証番号が違う」（' || split_part(l.ym, '-', 2)::int || '月分・下4桁 '
      || right(coalesce(public.leo_jg_jno(oc, o.is_test), ''), 4) || '）。確かめるまでこの行は計算に使いません');
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.leo_jg_flag(text, text, bigint, text) from public;
grant execute on function public.leo_jg_flag(text, text, bigint, text) to anon, authenticated;

-- ===== レオ側（ログイン職員）=====
-- リンクをまとめて発行（p_office_ids が null なら、有効で対象児童がいて事業所番号のある全事業所）。
-- 同じ月・同じ事業所の古いリンクは無効にする。既定：締切＝翌月3日、期限＝翌月末（日本時間）
create or replace function public.leo_jg_issue(p_ym text, p_office_ids bigint[] default null, p_deadline date default null, p_expires date default null)
returns int language plpgsql security definer set search_path = public, extensions as $$
declare o record; n int := 0; d date; e date; base date;
begin
  if not public.leo_jg_staff() then raise exception '会長・事務・レオの管理者のみ'; end if;
  if p_ym !~ '^\d{4}-\d{2}$' then raise exception '月の形が違います'; end if;
  base := (p_ym || '-01')::date;
  d := coalesce(p_deadline, (base + interval '1 month' + interval '2 days')::date);
  e := coalesce(p_expires, (base + interval '2 month' - interval '1 day')::date);
  if e < d then raise exception '期限は締切より後にしてください'; end if;
  for o in select f.* from public.leo_jg_office f
           where f.active and f.office_no is not null
             and (p_office_ids is null or f.id = any (p_office_ids))
             and (p_office_ids is not null or not f.is_test)
             and exists (select 1 from public.leo_jg_office_child c where c.office_id = f.id and c.active) loop
    update public.leo_jg_link set revoked_at = now() where ym = p_ym and office_id = o.id and revoked_at is null;
    insert into public.leo_jg_link (ym, office_id, token, deadline, expires_at)
    values (p_ym, o.id, encode(gen_random_bytes(24), 'hex') || encode(gen_random_bytes(8), 'hex'), d,
            ((e + 1)::timestamp at time zone 'Asia/Tokyo'));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.leo_jg_issue(text, bigint[], date, date) from public, anon;
grant execute on function public.leo_jg_issue(text, bigint[], date, date) to authenticated;

create or replace function public.leo_jg_revoke(p_link_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.leo_jg_staff() then raise exception '会長・事務・レオの管理者のみ'; end if;
  update public.leo_jg_link set revoked_at = now() where id = p_link_id and revoked_at is null;
end $$;
revoke all on function public.leo_jg_revoke(bigint) from public, anon;
grant execute on function public.leo_jg_revoke(bigint) to authenticated;

create or replace function public.leo_jg_resolve(p_flag_id bigint, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.leo_jg_staff() then raise exception '会長・事務・レオの管理者のみ'; end if;
  update public.leo_jg_numflag set resolved_at = now(), resolved_by = auth.uid(), resolve_note = nullif(left(trim(coalesce(p_note, '')), 300), '')
  where id = p_flag_id and resolved_at is null;
end $$;
revoke all on function public.leo_jg_resolve(bigint, text) from public, anon;
grant execute on function public.leo_jg_resolve(bigint, text) to authenticated;

-- 管理結果を確定（新しい版として残す）。計算は画面（leo_jogan_uke.js の jguCalc）で行い、ここでは形と権限を確かめて保存
create or replace function public.leo_jg_save_result(p_ym text, p_child text, p_kind int, p_cap int, p_leo_total int, p_leo_source text, p_lines jsonb, p_sheet jsonb, p_is_test boolean)
returns int language plpgsql security definer set search_path = public as $$
declare v int;
begin
  if not public.leo_jg_staff() then raise exception '会長・事務・レオの管理者のみ'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception '結果の行がありません'; end if;
  perform pg_advisory_xact_lock(hashtext('leo_jg_res:' || p_ym || ':' || p_child));
  select coalesce(max(version), 0) + 1 into v from public.leo_jg_result where ym = p_ym and child = p_child and is_test = coalesce(p_is_test, false);
  insert into public.leo_jg_result (ym, child, version, result_kind, cap, leo_total, leo_source, lines, sheet, is_test)
  values (p_ym, p_child, v, p_kind, p_cap, p_leo_total, p_leo_source, p_lines, p_sheet, coalesce(p_is_test, false));
  return v;
end $$;
revoke all on function public.leo_jg_save_result(text, text, int, int, int, text, jsonb, jsonb, boolean) from public, anon;
grant execute on function public.leo_jg_save_result(text, text, int, int, int, text, jsonb, jsonb, boolean) to authenticated;
