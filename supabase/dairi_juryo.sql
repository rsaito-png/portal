-- 法定代理受領通知（#dairi-juryo）
-- 対象事業所：レオ（児発・放デイ）・茶夢（生活介護）・金斗雲（居宅介護）
-- 事業所番号は既存設定テーブル（kin_office_setting / chamu_billing_settings）から動的取得し、コードに直書きしない。
-- 権限：閲覧・編集・送信記録は 会長・事務・請求担当（dairi_juryo_can()）、承認は 会長（is_chair()）のみ。

create or replace function public.dairi_juryo_can()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select coalesce(
    auth.uid() is not null
    and (
      public.is_chair()
      or public.can_seikyu()
      or exists (
        select 1 from public.staff_profiles sp
        where sp.user_id = auth.uid() and sp.active and sp.role = '事務'
      )
    ),
    false
  );
$$;

revoke all on function public.dairi_juryo_can() from public, anon;
grant execute on function public.dairi_juryo_can() to authenticated;

create table if not exists public.dairi_juryo_offices (
  office_key text primary key check (office_key in ('leo', 'chamu', 'kintoun')),
  sort_order integer not null default 0,
  office_name text not null,
  service_label text not null,
  office_no text, -- 茶夢・金斗雲は NULL（既存設定テーブル chamu_billing_settings / kin_office_setting から動的取得）
  address text not null,
  phone text not null,
  manager_name text not null,
  law_name text not null,
  benefit_name text not null,
  recipient_kind text not null check (recipient_kind in ('guardian', 'self')),
  target_label text not null,
  line_chat_url text,
  updated_at timestamptz not null default now()
);

insert into public.dairi_juryo_offices (
  office_key, sort_order, office_name, service_label, office_no,
  address, phone, manager_name, law_name, benefit_name,
  recipient_kind, target_label, line_chat_url
) values
  (
    'leo', 1, 'レオ', '児童発達支援・放課後等デイサービス', '2450201047',
    '三重県四日市市あさけが丘2-1-42', '070-6967-0011', '齊藤 連',
    '児童福祉法', '障害児通所給付費',
    'guardian', '対象児童名', 'https://chat.line.biz/U09e93081492c29e963d2bba78499043f'
  ),
  (
    'chamu', 2, '茶夢', '生活介護', null,
    '三重県四日市市あさけが丘2-1-42', '059-315-0697', '齊藤 連',
    '障害者総合支援法', '介護給付費',
    'self', '対象者名', null
  ),
  (
    'kintoun', 3, '金斗雲', '居宅介護', null,
    '三重県四日市市あさけが丘2-1-42', '059-315-0697', '大坪シズカ',
    '障害者総合支援法', '介護給付費',
    'self', '対象者名', null
  )
on conflict (office_key) do update set
  sort_order = excluded.sort_order,
  office_name = excluded.office_name,
  service_label = excluded.service_label,
  office_no = excluded.office_no,
  address = excluded.address,
  phone = excluded.phone,
  manager_name = excluded.manager_name,
  law_name = excluded.law_name,
  benefit_name = excluded.benefit_name,
  recipient_kind = excluded.recipient_kind,
  target_label = excluded.target_label,
  line_chat_url = excluded.line_chat_url,
  updated_at = now();

create table if not exists public.dairi_juryo_batches (
  id bigint generated always as identity primary key,
  office_key text not null references public.dairi_juryo_offices(office_key),
  ym text not null check (ym ~ '^\d{4}-\d{2}$'),
  payment_date date,
  issue_date date,
  source_kind text not null default 'portal_draft' check (source_kind in ('kokuho_pdf', 'manual', 'portal_draft')),
  source_file_name text,
  approved_at timestamptz,
  approved_by uuid references auth.users(id),
  approved_snapshot_hash text,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  unique (office_key, ym)
);

create table if not exists public.dairi_juryo_items (
  id bigint generated always as identity primary key,
  office_key text not null references public.dairi_juryo_offices(office_key),
  ym text not null check (ym ~ '^\d{4}-\d{2}$'),
  user_key text not null,
  target_name text not null,
  recipient_name text,
  jukyusha_no text,
  status text not null default 'ok' check (status in ('ok', 'henrei', 'horyu', 'missing')),
  status_reason text,
  total_yen integer check (total_yen is null or total_yen >= 0),
  benefit_yen integer check (benefit_yen is null or benefit_yen >= 0),
  burden_yen integer check (burden_yen is null or burden_yen >= 0),
  amount_source text not null default 'portal_draft' check (amount_source in ('kokuho_pdf', 'manual', 'portal_draft')),
  line_linked boolean not null default false,
  sent boolean not null default false,
  sent_at timestamptz,
  sent_by uuid references auth.users(id),
  note text,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  unique (office_key, ym, user_key)
);

create index if not exists idx_dairi_juryo_items_office_ym on public.dairi_juryo_items (office_key, ym);

alter table public.dairi_juryo_offices enable row level security;
alter table public.dairi_juryo_batches enable row level security;
alter table public.dairi_juryo_items enable row level security;

revoke all on public.dairi_juryo_offices, public.dairi_juryo_batches, public.dairi_juryo_items from public, anon;
grant select on public.dairi_juryo_offices to authenticated;
grant select, insert, update, delete on public.dairi_juryo_batches, public.dairi_juryo_items to authenticated;
grant usage, select on sequence public.dairi_juryo_batches_id_seq, public.dairi_juryo_items_id_seq to authenticated;

drop policy if exists dj_offices_sel on public.dairi_juryo_offices;
create policy dj_offices_sel on public.dairi_juryo_offices
  for select to authenticated
  using (public.dairi_juryo_can());

drop policy if exists dj_batches_sel on public.dairi_juryo_batches;
create policy dj_batches_sel on public.dairi_juryo_batches
  for select to authenticated
  using (public.dairi_juryo_can());

drop policy if exists dj_batches_ins on public.dairi_juryo_batches;
create policy dj_batches_ins on public.dairi_juryo_batches
  for insert to authenticated
  with check (public.dairi_juryo_can() and approved_at is null and approved_by is null);

drop policy if exists dj_batches_upd on public.dairi_juryo_batches;
create policy dj_batches_upd on public.dairi_juryo_batches
  for update to authenticated
  using (public.dairi_juryo_can())
  with check (
    public.dairi_juryo_can()
    and (
      public.is_chair()
      or (approved_at is null and approved_by is null)
    )
  );

drop policy if exists dj_items_sel on public.dairi_juryo_items;
create policy dj_items_sel on public.dairi_juryo_items
  for select to authenticated
  using (public.dairi_juryo_can());

drop policy if exists dj_items_ins on public.dairi_juryo_items;
create policy dj_items_ins on public.dairi_juryo_items
  for insert to authenticated
  with check (public.dairi_juryo_can() and sent = false and sent_at is null and sent_by is null);

drop policy if exists dj_items_upd on public.dairi_juryo_items;
create policy dj_items_upd on public.dairi_juryo_items
  for update to authenticated
  using (public.dairi_juryo_can())
  with check (public.dairi_juryo_can());

drop policy if exists dj_items_del on public.dairi_juryo_items;
create policy dj_items_del on public.dairi_juryo_items
  for delete to authenticated
  using (public.dairi_juryo_can());

-- 事業所マスタ取得（茶夢・金斗雲の事業所番号は既存設定テーブルから毎回動的取得）
create or replace function public.dairi_juryo_offices_get()
returns table (
  office_key text,
  sort_order integer,
  office_name text,
  service_label text,
  office_no text,
  address text,
  phone text,
  manager_name text,
  law_name text,
  benefit_name text,
  recipient_kind text,
  target_label text,
  line_chat_url text
)
language sql
stable
security definer
set search_path to 'public'
as $$
  select
    o.office_key,
    o.sort_order,
    o.office_name,
    o.service_label,
    case o.office_key
      when 'kintoun' then coalesce((select k.office_no from public.kin_office_setting k order by k.id desc limit 1), o.office_no)
      when 'chamu' then coalesce((select c.office_no from public.chamu_billing_settings c where c.id = 1 limit 1), o.office_no)
      else o.office_no
    end as office_no,
    o.address,
    o.phone,
    o.manager_name,
    o.law_name,
    o.benefit_name,
    o.recipient_kind,
    o.target_label,
    o.line_chat_url
  from public.dairi_juryo_offices o
  where public.dairi_juryo_can()
  order by o.sort_order;
$$;

revoke all on function public.dairi_juryo_offices_get() from public, anon;
grant execute on function public.dairi_juryo_offices_get() to authenticated;

-- 会長承認 RPC（is_chair() のみ許可）
create or replace function public.dairi_juryo_approve(
  p_office text,
  p_ym text,
  p_approve boolean,
  p_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_batch public.dairi_juryo_batches;
  v_ok_cnt integer;
  v_min_date date;
begin
  if not public.is_chair() then
    raise exception '会長のみ承認できます';
  end if;

  select * into v_batch
  from public.dairi_juryo_batches
  where office_key = p_office and ym = p_ym;

  if not found then
    raise exception '対象月のデータがまだ保存されていません';
  end if;

  if p_approve then
    if v_batch.issue_date is null then
      raise exception '発行日を入力してください（国保連の支払日以降）';
    end if;
    v_min_date := (to_date(p_ym || '-01', 'YYYY-MM-DD') + interval '2 months')::date;
    if v_batch.issue_date < v_min_date then
      raise exception '発行日は提供月の翌々月（国保連の支払日以降）にしてください';
    end if;
    if v_batch.payment_date is not null and v_batch.issue_date < v_batch.payment_date then
      raise exception '発行日は国保連の支払日以降にしてください';
    end if;
    select count(*) into v_ok_cnt
    from public.dairi_juryo_items
    where office_key = p_office and ym = p_ym and status = 'ok'
      and total_yen is not null and benefit_yen is not null and burden_yen is not null;
    if v_ok_cnt = 0 then
      raise exception '通知対象（金額確定済み）の人がいません';
    end if;

    update public.dairi_juryo_batches
    set approved_at = now(),
        approved_by = auth.uid(),
        approved_snapshot_hash = coalesce(p_hash, ''),
        updated_by = auth.uid(),
        updated_at = now()
    where id = v_batch.id
    returning * into v_batch;
  else
    update public.dairi_juryo_batches
    set approved_at = null,
        approved_by = null,
        approved_snapshot_hash = null,
        updated_by = auth.uid(),
        updated_at = now()
    where id = v_batch.id
    returning * into v_batch;
  end if;

  return to_jsonb(v_batch);
end;
$$;

revoke all on function public.dairi_juryo_approve(text, text, boolean, text) from public, anon;
grant execute on function public.dairi_juryo_approve(text, text, boolean, text) to authenticated;

-- 送信済みチェック RPC（会長承認済みバッチでのみ sent=true を許可）
create or replace function public.dairi_juryo_mark_sent(
  p_item_id bigint,
  p_sent boolean
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_item public.dairi_juryo_items;
  v_approved timestamptz;
begin
  if not public.dairi_juryo_can() then
    raise exception '権限がありません';
  end if;

  select * into v_item from public.dairi_juryo_items where id = p_item_id;
  if not found then
    raise exception '対象データが見つかりません';
  end if;

  if p_sent then
    if v_item.status <> 'ok' then
      raise exception '返戻・保留・未確定の人は送信済みにできません';
    end if;
    select approved_at into v_approved
    from public.dairi_juryo_batches
    where office_key = v_item.office_key and ym = v_item.ym;
    if v_approved is null then
      raise exception '会長の承認前には送信済みにできません';
    end if;
  end if;

  update public.dairi_juryo_items
  set sent = p_sent,
      sent_at = case when p_sent then now() else null end,
      sent_by = case when p_sent then auth.uid() else null end,
      updated_by = auth.uid(),
      updated_at = now()
  where id = p_item_id
  returning * into v_item;

  return to_jsonb(v_item);
end;
$$;

revoke all on function public.dairi_juryo_mark_sent(bigint, boolean) from public, anon;
grant execute on function public.dairi_juryo_mark_sent(bigint, boolean) to authenticated;
