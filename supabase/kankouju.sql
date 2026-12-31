-- 官公需（#kankouju）：入札案件の進み具合の一覧。2026-12-29
-- 権限：会長（is_chair）と事務（staff_profiles の有効な role='事務'）のみ。sct管理者・一般職員は見られない。
-- Bot からの書き込みは Edge Function kankouju-bid が限定トークンのハッシュを渡して行う。DBにはハッシュだけを持つ。
-- ※公開リポジトリのため、このSQLには案件の実データ・個人名・入札金額・トークンを書かないこと。

create or replace function public.kankouju_can()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select current_user in ('postgres', 'supabase_admin')
    or coalesce(auth.role(), '') = 'service_role'
    or (
      auth.uid() is not null
      and (
        public.is_chair()
        or exists (
          select 1 from public.staff_profiles sp
          where sp.user_id = auth.uid() and sp.active and sp.role = '事務'
        )
      )
    );
$$;
revoke all on function public.kankouju_can() from public, anon;
grant execute on function public.kankouju_can() to authenticated;

create table if not exists public.kankouju_bids (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
  kind text not null default '入札' check (kind in ('入札', '資格')),
  external_no text,
  issuer text not null default '',
  title text not null,
  source_url text,
  stage text not null default '見つけた'
    check (stage in ('見つけた', '検討', '応札', '開札', '落札', '辞退', '見送り', '落選', '納品', '請求', '完了')),
  deadline_at timestamptz,      -- 応札前の締切（参加意向・提案書・見積など）
  opening_at timestamptz,       -- 開札日
  delivery_at timestamptz,     -- 落札後の契約・納品の期限
  next_at timestamptz,         -- 画面に出す「次の期限」（空なら段階から自動で選ぶ）
  next_label text not null default '',
  next_action text not null default '',
  owner_bot text not null default '',
  manual_updated_at timestamptz,
  bot_updated_at timestamptz,
  updated_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists kankouju_bids_url_uq on public.kankouju_bids (source_url) where source_url is not null and source_url <> '';
create unique index if not exists kankouju_bids_extno_uq on public.kankouju_bids (external_no) where external_no is not null and external_no <> '';

create table if not exists public.kankouju_bid_events (
  id bigint generated always as identity primary key,
  bid_id text not null references public.kankouju_bids(id) on delete cascade,
  at timestamptz not null default now(),
  source text not null check (source in ('bot', 'manual', 'seed')),
  actor text not null default '',
  stage_from text,
  stage_to text,
  next_action_from text,
  next_action_to text,
  note text not null default '',
  detail jsonb not null default '{}'::jsonb
);
create index if not exists kankouju_bid_events_bid_idx on public.kankouju_bid_events (bid_id, at desc);

create table if not exists public.kankouju_bot_tokens (
  name text primary key,
  token_hash text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

alter table public.kankouju_bids enable row level security;
alter table public.kankouju_bid_events enable row level security;
alter table public.kankouju_bot_tokens enable row level security;

drop policy if exists kankouju_bids_sel on public.kankouju_bids;
create policy kankouju_bids_sel on public.kankouju_bids for select to authenticated using (public.kankouju_can());
drop policy if exists kankouju_events_sel on public.kankouju_bid_events;
create policy kankouju_events_sel on public.kankouju_bid_events for select to authenticated using (public.kankouju_can());
-- 書き込みは関数経由のみ。トークン表は誰にも直接見せない（ポリシーなし）。
revoke all on public.kankouju_bids, public.kankouju_bid_events, public.kankouju_bot_tokens from anon;
revoke insert, update, delete, truncate on public.kankouju_bids, public.kankouju_bid_events from authenticated;
revoke all on public.kankouju_bot_tokens from authenticated;
grant select on public.kankouju_bids, public.kankouju_bid_events to authenticated;

-- 段階の順番（後戻り判定用）
create or replace function public.kankouju_rank(p_stage text)
returns int language sql immutable as $$
  select case p_stage
    when '見つけた' then 1 when '検討' then 2 when '応札' then 3 when '開札' then 4
    when '落札' then 5 when '辞退' then 5 when '見送り' then 5 when '落選' then 5
    when '納品' then 6 when '請求' then 7 when '完了' then 8 else 0 end
$$;

-- 次の期限：next_at があればそれ。なければ 応札前=締切、応札後=開札日、落札後=契約・納品の期限
create or replace function public.kankouju_due(b public.kankouju_bids)
returns timestamptz language sql stable as $$
  select coalesce(b.next_at, case
    when b.stage in ('見つけた', '検討') then b.deadline_at
    when b.stage in ('応札', '開札') then coalesce(b.opening_at, b.deadline_at)
    when b.stage in ('落札', '納品', '請求') then b.delivery_at
    else null end)
$$;

-- 一覧（画面用）。次の期限が近い順、不明は最後
create or replace function public.kankouju_list()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare r jsonb;
begin
  if not public.kankouju_can() then raise exception 'この画面を開く権限がありません' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.due_at asc nulls last, x.id), '[]'::jsonb) into r
  from (
    select b.*, public.kankouju_due(b) as due_at,
      (select max(e.at) from public.kankouju_bid_events e where e.bid_id = b.id) as last_event_at
    from public.kankouju_bids b
  ) x;
  return r;
end $$;
revoke all on function public.kankouju_list() from public, anon;
grant execute on function public.kankouju_list() to authenticated;

-- 画面からの訂正（段階・次の手・期限）。変更は履歴に残す
create or replace function public.kankouju_save(
  p_id text, p_stage text, p_next_action text, p_next_at timestamptz, p_next_label text, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare o public.kankouju_bids; n public.kankouju_bids;
begin
  if not public.kankouju_can() or auth.uid() is null then raise exception 'この画面を直す権限がありません' using errcode = '42501'; end if;
  select * into o from public.kankouju_bids where id = p_id for update;
  if not found then raise exception '案件が見つかりません'; end if;
  update public.kankouju_bids set
    stage = coalesce(nullif(p_stage, ''), stage),
    next_action = coalesce(p_next_action, next_action),
    next_at = p_next_at,
    next_label = coalesce(p_next_label, next_label),
    manual_updated_at = now(), updated_at = now(), updated_by = '画面'
  where id = p_id returning * into n;
  insert into public.kankouju_bid_events (bid_id, source, actor, stage_from, stage_to, next_action_from, next_action_to, note, detail)
  values (p_id, 'manual', '画面', o.stage, n.stage, o.next_action, n.next_action, coalesce(p_note, ''),
    jsonb_build_object('next_at_from', o.next_at, 'next_at_to', n.next_at, 'next_label_from', o.next_label, 'next_label_to', n.next_label));
  return to_jsonb(n);
end $$;
revoke all on function public.kankouju_save(text, text, text, timestamptz, text, text) from public, anon;
grant execute on function public.kankouju_save(text, text, text, timestamptz, text, text) to authenticated;

-- 画面からの新規登録
create or replace function public.kankouju_add(
  p_id text, p_title text, p_issuer text, p_stage text, p_deadline_at timestamptz, p_url text, p_kind text default '入札')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare n public.kankouju_bids;
begin
  if not public.kankouju_can() or auth.uid() is null then raise exception '登録する権限がありません' using errcode = '42501'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception '件名を入れてください'; end if;
  insert into public.kankouju_bids (id, kind, issuer, title, source_url, stage, deadline_at, manual_updated_at, updated_by)
  values (p_id, coalesce(nullif(p_kind, ''), '入札'), coalesce(p_issuer, ''), trim(p_title), nullif(p_url, ''),
          coalesce(nullif(p_stage, ''), '見つけた'), p_deadline_at, now(), '画面')
  returning * into n;
  insert into public.kankouju_bid_events (bid_id, source, actor, stage_to, next_action_to, note)
  values (n.id, 'manual', '画面', n.stage, n.next_action, '画面から登録');
  return to_jsonb(n);
end $$;
revoke all on function public.kankouju_add(text, text, text, text, timestamptz, text, text) from public, anon;
grant execute on function public.kankouju_add(text, text, text, text, timestamptz, text, text) to authenticated;

-- 履歴（画面用）
create or replace function public.kankouju_history(p_id text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare r jsonb;
begin
  if not public.kankouju_can() then raise exception 'この画面を開く権限がありません' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(e) order by e.at desc), '[]'::jsonb) into r
  from (select * from public.kankouju_bid_events where bid_id = p_id order by at desc limit 30) e;
  return r;
end $$;
revoke all on function public.kankouju_history(text) from public, anon;
grant execute on function public.kankouju_history(text) to authenticated;

-- Bot 用。Edge Function が service_role で呼ぶ。p_hash はトークンの sha256（hex）
-- p: {op:'set'|'new'|'list', id, stage, next_action, force, title, issuer, deadline, opening, delivery, url, label, bot, kind, external_no, next_at}
create or replace function public.kankouju_bot_write(p_hash text, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  tok text;
  op text := coalesce(p->>'op', 'set');
  bid text := p->>'id';
  o public.kankouju_bids;
  n public.kankouju_bids;
  v_stage text := nullif(p->>'stage', '');
  v_next text := p->>'next_action';
  v_force boolean := coalesce((p->>'force')::boolean, false);
  changed boolean := false;
  actor text := coalesce(nullif(p->>'bot', ''), 'Bot');
begin
  select name into tok from public.kankouju_bot_tokens where token_hash = p_hash and active;
  if tok is null then return jsonb_build_object('ok', false, 'code', 'unauthorized', 'message', 'トークンが正しくありません'); end if;
  update public.kankouju_bot_tokens set last_used_at = now() where name = tok;

  if op = 'list' then
    return jsonb_build_object('ok', true, 'rows', (
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'stage', x.stage, 'title', x.title, 'issuer', x.issuer,
        'due_at', x.due_at, 'next_action', x.next_action, 'owner_bot', x.owner_bot) order by x.due_at asc nulls last, x.id), '[]'::jsonb)
      from (select b.*, public.kankouju_due(b) as due_at from public.kankouju_bids b) x));
  end if;

  if bid is null or bid !~ '^[a-z0-9][a-z0-9_-]{0,63}$' then
    return jsonb_build_object('ok', false, 'code', 'bad_id', 'message', '案件IDは英小文字・数字・-・_ で入れてください');
  end if;
  if v_stage is not null and public.kankouju_rank(v_stage) = 0 then
    return jsonb_build_object('ok', false, 'code', 'bad_stage', 'message', '段階は 見つけた/検討/応札/開札/落札/辞退/見送り/落選/納品/請求/完了 のどれかです');
  end if;

  select * into o from public.kankouju_bids where id = bid for update;

  if not found then
    if op <> 'new' then
      return jsonb_build_object('ok', false, 'code', 'not_found', 'message', '案件ID ' || bid || ' はありません。新しく登録するときは --new を付けてください');
    end if;
    if coalesce(trim(p->>'title'), '') = '' then
      return jsonb_build_object('ok', false, 'code', 'need_title', 'message', '--new には --title が必要です');
    end if;
    insert into public.kankouju_bids (id, kind, external_no, issuer, title, source_url, stage, deadline_at, opening_at, delivery_at, next_at, next_label, next_action, owner_bot, bot_updated_at, updated_by)
    values (bid, coalesce(nullif(p->>'kind', ''), '入札'), nullif(p->>'external_no', ''), coalesce(p->>'issuer', ''), trim(p->>'title'), nullif(p->>'url', ''),
      coalesce(v_stage, '見つけた'), (p->>'deadline')::timestamptz, (p->>'opening')::timestamptz, (p->>'delivery')::timestamptz, (p->>'next_at')::timestamptz,
      coalesce(p->>'label', ''), coalesce(v_next, ''), actor, now(), actor)
    returning * into n;
    insert into public.kankouju_bid_events (bid_id, source, actor, stage_to, next_action_to, note) values (bid, 'bot', actor, n.stage, n.next_action, '新規登録');
    return jsonb_build_object('ok', true, 'code', 'created', 'row', to_jsonb(n));
  end if;

  if op = 'new' then
    -- 同じIDが既にある：同じ内容なら何もしない
    if o.title = trim(coalesce(p->>'title', o.title)) and (v_stage is null or v_stage = o.stage) then
      return jsonb_build_object('ok', true, 'code', 'unchanged', 'message', 'すでに登録されています', 'row', to_jsonb(o));
    end if;
    return jsonb_build_object('ok', false, 'code', 'exists', 'message', '案件ID ' || bid || ' はすでにあります。段階を進めるときは --new を外してください');
  end if;

  -- 変更後の値を作る
  n := o;
  if v_stage is not null then n.stage := v_stage; end if;
  if v_next is not null then n.next_action := v_next; end if;
  if p ? 'deadline' then n.deadline_at := (p->>'deadline')::timestamptz; end if;
  if p ? 'opening' then n.opening_at := (p->>'opening')::timestamptz; end if;
  if p ? 'delivery' then n.delivery_at := (p->>'delivery')::timestamptz; end if;
  if p ? 'next_at' then n.next_at := (p->>'next_at')::timestamptz; end if;
  if p ? 'label' then n.next_label := coalesce(p->>'label', ''); end if;
  if p ? 'url' and coalesce(p->>'url', '') <> '' then n.source_url := p->>'url'; end if;

  if n.stage = o.stage and n.next_action = o.next_action and n.deadline_at is not distinct from o.deadline_at
     and n.opening_at is not distinct from o.opening_at and n.delivery_at is not distinct from o.delivery_at
     and n.next_at is not distinct from o.next_at and n.next_label = o.next_label and n.source_url is not distinct from o.source_url then
    return jsonb_build_object('ok', true, 'code', 'unchanged', 'message', '同じ内容なので変更しませんでした', 'row', to_jsonb(o));
  end if;

  if not v_force then
    if public.kankouju_rank(n.stage) < public.kankouju_rank(o.stage) then
      return jsonb_build_object('ok', false, 'code', 'regression', 'message',
        '段階が後戻りします（今は「' || o.stage || '」、書き込みは「' || n.stage || '」）。正しければ --force を付けてください', 'row', to_jsonb(o));
    end if;
    if o.manual_updated_at is not null and (o.bot_updated_at is null or o.manual_updated_at > o.bot_updated_at) then
      return jsonb_build_object('ok', false, 'code', 'stale_manual', 'message',
        '画面で手直しされた後です（今は「' || o.stage || '」／次の手「' || o.next_action || '」）。上書きするなら --force を付けてください', 'row', to_jsonb(o));
    end if;
  end if;

  update public.kankouju_bids set stage = n.stage, next_action = n.next_action, deadline_at = n.deadline_at, opening_at = n.opening_at,
    delivery_at = n.delivery_at, next_at = n.next_at, next_label = n.next_label, source_url = n.source_url,
    bot_updated_at = now(), updated_at = now(), updated_by = actor
  where id = bid returning * into n;
  insert into public.kankouju_bid_events (bid_id, source, actor, stage_from, stage_to, next_action_from, next_action_to, note)
  values (bid, 'bot', actor, o.stage, n.stage, o.next_action, n.next_action, case when v_force then 'force' else '' end);
  return jsonb_build_object('ok', true, 'code', 'updated', 'row', to_jsonb(n));
end $$;
revoke all on function public.kankouju_bot_write(text, jsonb) from public, anon, authenticated;
grant execute on function public.kankouju_bot_write(text, jsonb) to service_role;

-- 官公需：kankouju_can() の修正。security definer の中では current_user が所有者になるため、全員が true になっていた。
-- auth.role() だけで判定する（SQLエディタ・service_role は auth.uid() も auth.role() も無い／service_role）。
create or replace function public.kankouju_can()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(auth.role(), '') = 'service_role'
    or (auth.uid() is null and coalesce(auth.role(), '') = '' and session_user in ('postgres', 'supabase_admin'))
    or (
      auth.uid() is not null
      and (
        public.is_chair()
        or exists (
          select 1 from public.staff_profiles sp
          where sp.user_id = auth.uid() and sp.active and sp.role = '事務'
        )
      )
    );
$$;
revoke all on function public.kankouju_can() from public, anon;
grant execute on function public.kankouju_can() to authenticated;

-- 2026-12-31：案件ごとの枝ページ用まとめ情報（PDFリンク・要点・TODO・メモ）
alter table public.kankouju_bids
  add column if not exists brief jsonb not null default '{}'::jsonb;

create or replace function public.kankouju_save_brief(p_id text, p_brief jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare n public.kankouju_bids;
begin
  if not public.kankouju_can() or auth.uid() is null then
    raise exception 'この画面を直す権限がありません' using errcode = '42501';
  end if;
  update public.kankouju_bids
  set brief = coalesce(p_brief, '{}'::jsonb),
      manual_updated_at = now(),
      updated_at = now(),
      updated_by = '画面'
  where id = p_id
  returning * into n;
  if not found then
    raise exception '案件が見つかりません';
  end if;
  return to_jsonb(n);
end $$;
revoke all on function public.kankouju_save_brief(text, jsonb) from public, anon;
grant execute on function public.kankouju_save_brief(text, jsonb) to authenticated;
