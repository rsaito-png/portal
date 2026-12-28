-- 総務・経理「見るだけボード」（#board）
-- 権限：会長（is_chair）と事務（role = '事務'）のみ参照・更新可能。一般職員には一切見えない。
-- ※公開リポジトリのため、このSQLには職員の実名・実金額・口座情報などの実データを一切書かないこと。

create or replace function public.board_can()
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
revoke all on function public.board_can() from public, anon;
grant execute on function public.board_can() to authenticated;

-- 1. 経理ボードのスナップショット（Grok Bot が freee 等から自動同期して最新行を upsert）
create table if not exists public.keiri_board_snapshot (
  id text primary key,
  synced_at timestamptz not null default now(),
  bank_name text not null default '',
  bank_balance bigint not null default 0,
  bank_synced_at timestamptz,
  jcb_amount bigint not null default 0,
  jcb_source text not null default '',
  jcb_due_date date,
  monthly_pl jsonb not null default '[]'::jsonb,
  unprocessed_count int not null default 0,
  unprocessed_items jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.keiri_board_snapshot enable row level security;
drop policy if exists keiri_board_snapshot_sel on public.keiri_board_snapshot;
drop policy if exists keiri_board_snapshot_ins on public.keiri_board_snapshot;
drop policy if exists keiri_board_snapshot_upd on public.keiri_board_snapshot;
drop policy if exists keiri_board_snapshot_del on public.keiri_board_snapshot;
create policy keiri_board_snapshot_sel on public.keiri_board_snapshot
  for select to authenticated using (public.board_can());
create policy keiri_board_snapshot_ins on public.keiri_board_snapshot
  for insert to authenticated with check (public.board_can());
create policy keiri_board_snapshot_upd on public.keiri_board_snapshot
  for update to authenticated using (public.board_can()) with check (public.board_can());
create policy keiri_board_snapshot_del on public.keiri_board_snapshot
  for delete to authenticated using (public.board_can());

grant select, insert, update, delete on public.keiri_board_snapshot to authenticated;

-- 2. 月次の納税・定例支払い期限リスト
create table if not exists public.keiri_monthly_payments (
  id bigserial primary key,
  month_key text not null check (month_key ~ '^\d{4}-\d{2}$'),
  item_key text not null check (char_length(btrim(item_key)) between 1 and 60),
  label text not null check (char_length(btrim(label)) between 1 and 120),
  amount bigint not null default 0 check (amount >= 0),
  due_date date not null,
  due_note text not null default '',
  source_note text not null default '',
  paid boolean not null default false,
  paid_at timestamptz,
  sort_order int not null default 0,
  updated_at timestamptz not null default now(),
  unique (month_key, item_key)
);
create index if not exists keiri_monthly_payments_month on public.keiri_monthly_payments (month_key, sort_order, id);

alter table public.keiri_monthly_payments enable row level security;
drop policy if exists keiri_monthly_payments_sel on public.keiri_monthly_payments;
drop policy if exists keiri_monthly_payments_ins on public.keiri_monthly_payments;
drop policy if exists keiri_monthly_payments_upd on public.keiri_monthly_payments;
drop policy if exists keiri_monthly_payments_del on public.keiri_monthly_payments;
create policy keiri_monthly_payments_sel on public.keiri_monthly_payments
  for select to authenticated using (public.board_can());
create policy keiri_monthly_payments_ins on public.keiri_monthly_payments
  for insert to authenticated with check (public.board_can());
create policy keiri_monthly_payments_upd on public.keiri_monthly_payments
  for update to authenticated using (public.board_can()) with check (public.board_can());
create policy keiri_monthly_payments_del on public.keiri_monthly_payments
  for delete to authenticated using (public.board_can());

grant select, insert, update, delete on public.keiri_monthly_payments to authenticated;
grant usage, select on sequence public.keiri_monthly_payments_id_seq to authenticated;

-- 補助：土日のとき翌営業日（月曜）へずらす
create or replace function public.board_next_weekday(p_date date)
returns date
language sql
immutable
as $$
  select case extract(isodow from p_date)
    when 6 then p_date + 2
    when 7 then p_date + 1
    else p_date
  end;
$$;
revoke all on function public.board_next_weekday(date) from public, anon;
grant execute on function public.board_next_weekday(date) to authenticated;

-- 3. RPC: 総務・経理ボード一括取得
create or replace function public.soumu_keiri_board_get(p_month text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_now_jst timestamp := (now() at time zone 'Asia/Tokyo');
  v_today date := v_now_jst::date;
  v_cur_m int := extract(month from v_now_jst)::int;
  v_fy int := case when extract(month from v_now_jst)::int >= 4
                   then extract(year from v_now_jst)::int
                   else extract(year from v_now_jst)::int - 1 end;
  v_cur_m_idx int := case when extract(month from v_now_jst)::int >= 4
                          then extract(month from v_now_jst)::int - 4
                          else extract(month from v_now_jst)::int + 8 end;
  v_month text;
  v_snap jsonb;
  v_payments jsonb;
  v_months jsonb;
  v_bank_bal bigint := 0;
  v_unpaid_total bigint := 0;
  v_diff bigint := 0;
  v_soumu_items jsonb := '[]'::jsonb;
  v_cnt_sign int := 0;
  v_cnt_me int := 0;
  v_cnt_onboard int := 0;
  v_cnt_training int := 0;
  v_cnt_overdue int := 0;
begin
  if not public.board_can() then
    raise exception '権限がありません';
  end if;

  -- 対象月：指定があればそれ。省略時は登録済みの最新月（当月以降があれば当月または翌月、なければ最新）
  if p_month is not null and p_month ~ '^\d{4}-\d{2}$' then
    v_month := p_month;
  else
    select coalesce(
      (select month_key from public.keiri_monthly_payments
       where month_key >= to_char(v_today, 'YYYY-MM')
       order by month_key desc limit 1),
      (select month_key from public.keiri_monthly_payments
       order by month_key desc limit 1),
      to_char(v_today, 'YYYY-MM')
    ) into v_month;
  end if;

  select coalesce(
    (select jsonb_build_object(
      'id', s.id,
      'synced_at', s.synced_at,
      'bank_name', s.bank_name,
      'bank_balance', s.bank_balance,
      'bank_synced_at', s.bank_synced_at,
      'jcb_amount', s.jcb_amount,
      'jcb_source', s.jcb_source,
      'jcb_due_date', s.jcb_due_date,
      'monthly_pl', s.monthly_pl,
      'unprocessed_count', s.unprocessed_count,
      'unprocessed_items', s.unprocessed_items,
      'updated_at', s.updated_at
    ) from public.keiri_board_snapshot s where s.id = 'latest' limit 1),
    jsonb_build_object(
      'id', 'latest',
      'synced_at', null,
      'bank_name', '',
      'bank_balance', 0,
      'bank_synced_at', null,
      'jcb_amount', 0,
      'jcb_source', '',
      'jcb_due_date', null,
      'monthly_pl', '[]'::jsonb,
      'unprocessed_count', 0,
      'unprocessed_items', '[]'::jsonb,
      'updated_at', null
    )
  ) into v_snap;

  v_bank_bal := coalesce((v_snap->>'bank_balance')::bigint, 0);

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', p.id,
      'month_key', p.month_key,
      'item_key', p.item_key,
      'label', p.label,
      'amount', p.amount,
      'due_date', p.due_date,
      'due_note', p.due_note,
      'source_note', p.source_note,
      'paid', p.paid,
      'paid_at', p.paid_at,
      'sort_order', p.sort_order
    ) order by p.sort_order, p.due_date, p.id
  ), '[]'::jsonb)
  into v_payments
  from public.keiri_monthly_payments p
  where p.month_key = v_month;

  select coalesce(sum(p.amount), 0)
  into v_unpaid_total
  from public.keiri_monthly_payments p
  where p.month_key = v_month and not p.paid;

  v_diff := v_bank_bal - v_unpaid_total;

  select coalesce(jsonb_agg(m.month_key order by m.month_key desc), '[]'::jsonb)
  into v_months
  from (select distinct month_key from public.keiri_monthly_payments) m;

  -- 総務ボード：既存テーブルからリアルタイム集計（完了済みの人は返さない）
  with active_sp as (
    select
      sp.user_id,
      coalesce(nullif(btrim(sp.full_name), ''), nullif(btrim(sp.nikki_name), ''), '名称未設定') as display_name,
      replace(replace(coalesce(nullif(btrim(sp.full_name), ''), nullif(btrim(sp.nikki_name), ''), ''), ' ', ''), '　', '') as norm_name,
      coalesce(sp.office, '') as office,
      coalesce(sp.is_chair, false) as is_chair,
      prm.hire_date as prm_hire_date,
      prm.retire_date as prm_retire_date
    from public.staff_profiles sp
    left join public.payroll_rate_master prm on prm.user_id = sp.user_id and prm.active
    where sp.active
      and not coalesce(sp.is_chair, false)
      and coalesce(sp.full_name, sp.nikki_name, '') not like '%共有%'
  ),
  doc_agg as (
    select
      d.user_id,
      bool_or(d.doc_type = 'labor_contract' and d.status in ('signed', 'paper')) as contract_ok,
      bool_or(d.doc_type = 'labor_contract' and d.status = 'issued') as contract_issued,
      bool_or(d.doc_type = 'confidentiality' and d.status in ('signed', 'paper')) as pledge_ok,
      bool_or(d.doc_type = 'confidentiality' and d.status = 'issued') as pledge_issued
    from public.staff_docs d
    where d.status not in ('superseded', 'void')
    group by d.user_id
  ),
  -- 法定研修：ht_staff（在籍かつ ht_notice_exclude 対象外）ごとに今月までに必要な未受講研修を抽出
  ht_base as (
    select
      hs.id as staff_id,
      hs.name as staff_name,
      replace(replace(coalesce(hs.name, ''), ' ', ''), '　', '') as norm_name,
      hs.auth_user_id,
      hs.hired,
      hs.main_office,
      coalesce(hs.sub_offices, '{}'::text[]) as sub_offices
    from public.ht_staff hs
    where hs.status = '在籍'
      and not exists (select 1 from public.ht_notice_exclude ex where ex.staff_id = hs.id)
  ),
  ht_missing as (
    select
      hb.staff_id,
      hb.norm_name,
      hb.auth_user_id,
      hb.hired,
      array_agg(distinct t.name order by t.name) as missing_trainings
    from ht_base hb
    join public.ht_offices_t o
      on o.id = hb.main_office or o.id = any(hb.sub_offices)
    join public.ht_trainings t
      on t.active
      and ('全事業' = any(t.target_types) or t.target_types && o.types)
    where (o.start_date is null or o.start_date <= v_today)
      and least(
        coalesce(t.times_per_year, 1),
        (
          select count(*)::int from unnest(coalesce(t.months, '{}'::int[])) m
          where (case when m >= 4 then m - 4 else m + 8 end) <= v_cur_m_idx
        )
      ) > (
        select count(*)::int from public.ht_records r
        where r.fy = v_fy
          and r.staff_id = hb.staff_id
          and r.training_id = t.id
          and coalesce(r.passed, '') not in ('不合格', '×', 'fail')
          and (o.id = any(coalesce(r.offices, '{}'::text[])) or coalesce(array_length(r.offices, 1), 0) = 0)
      )
    group by hb.staff_id, hb.norm_name, hb.auth_user_id, hb.hired
  ),
  combined as (
    select
      sp.user_id,
      sp.display_name,
      sp.office,
      coalesce(sp.prm_hire_date, hm.hired) as hire_date,
      coalesce(da.contract_ok, false) as contract_ok,
      coalesce(da.contract_issued, false) as contract_issued,
      coalesce(da.pledge_ok, false) as pledge_ok,
      coalesce(da.pledge_issued, false) as pledge_issued,
      exists (select 1 from public.staff_bank_accounts b where b.user_id = sp.user_id) as bank_ok,
      exists (select 1 from public.staff_my_numbers mn where mn.user_id = sp.user_id) as mn_ok,
      coalesce(hm.missing_trainings, '{}'::text[]) as missing_trainings
    from active_sp sp
    left join doc_agg da on da.user_id = sp.user_id
    left join ht_missing hm on hm.auth_user_id = sp.user_id or (hm.auth_user_id is null and hm.norm_name = sp.norm_name)
    where sp.prm_retire_date is null or sp.prm_retire_date >= v_today
  ),
  per_person as (
    select
      c.user_id,
      c.display_name,
      c.office,
      c.hire_date,
      (not c.contract_ok or not c.pledge_ok) as need_sign,
      (not c.bank_ok or not c.mn_ok) as need_me,
      (
        c.hire_date is not null
        and c.hire_date between (v_today - 45) and (v_today + 30)
        and (not c.bank_ok or not c.mn_ok or not c.contract_ok or not c.pledge_ok)
      ) as need_onboard,
      (coalesce(array_length(c.missing_trainings, 1), 0) > 0) as need_training,
      case
        when c.hire_date is not null
         and c.hire_date <= v_today
         and c.hire_date >= (v_today - 45)
         and (not c.bank_ok or not c.mn_ok or not c.contract_ok or not c.pledge_ok)
         and public.board_next_weekday(c.hire_date + 5) < v_today
        then true else false
      end as is_overdue,
      (
        -- バッジ配列を組み立て
        coalesce((
          select jsonb_agg(b) from (
            -- 入社手続き期限（直近・予定入社かつ書類/口座未完了のとき）
            select jsonb_build_object(
              'cat', 'onboard',
              'kind', case when public.board_next_weekday(c.hire_date + 5) < v_today then 'over' else 'soon' end,
              'text', '健保・厚年 資格取得届（期限 ' || to_char(public.board_next_weekday(c.hire_date + 5), 'FMMM/FMDD')
                      || case when public.board_next_weekday(c.hire_date + 5) < v_today then ' 超過）' else '）' end
            ) as b
            where c.hire_date is not null
              and c.hire_date between (v_today - 45) and (v_today + 30)
              and (not c.bank_ok or not c.mn_ok or not c.contract_ok or not c.pledge_ok)

            union all
            select jsonb_build_object(
              'cat', 'onboard',
              'kind', case when public.board_next_weekday((date_trunc('month', c.hire_date) + interval '1 month' + interval '9 days')::date) < v_today then 'over' else 'soon' end,
              'text', '雇用保険 資格取得届（期限 ' || to_char(public.board_next_weekday((date_trunc('month', c.hire_date) + interval '1 month' + interval '9 days')::date), 'FMMM/FMDD')
                      || case when public.board_next_weekday((date_trunc('month', c.hire_date) + interval '1 month' + interval '9 days')::date) < v_today then ' 超過）' else '）' end
            )
            where c.hire_date is not null
              and c.hire_date between (v_today - 45) and (v_today + 30)
              and (not c.bank_ok or not c.mn_ok or not c.contract_ok or not c.pledge_ok)

            union all
            -- 契約書・誓約書
            select jsonb_build_object(
              'cat', 'sign',
              'kind', 'red',
              'text', case
                when not c.contract_ok and not c.pledge_ok then
                  case when c.contract_issued or c.pledge_issued then '契約書・誓約書 署名待ち' else '契約書署名 未完了' end
                when not c.contract_ok then
                  case when c.contract_issued then '労働契約書 署名待ち' else '労働契約書 未完了' end
                else
                  case when c.pledge_issued then '誓約書 署名待ち' else '誓約書 未完了' end
              end
            )
            where not c.contract_ok or not c.pledge_ok

            union all
            -- 給与口座・マイナンバー
            select jsonb_build_object(
              'cat', 'me',
              'kind', 'red',
              'text', case
                when not c.bank_ok and not c.mn_ok then '給与口座・マイナンバー 未登録'
                when not c.bank_ok then '給与口座 未登録'
                else 'マイナンバー 未登録'
              end
            )
            where not c.bank_ok or not c.mn_ok

            union all
            -- 法定研修（未受講）
            select jsonb_build_object(
              'cat', 'training',
              'kind', 'pur',
              'text', '法定研修（' || tr_name || '）未受講'
            )
            from unnest(c.missing_trainings) as tr_name
          ) sub
        ), '[]'::jsonb)
      ) as badges,
      case
        when c.hire_date is not null and c.hire_date between (v_today - 45) and (v_today + 30) and (not c.bank_ok or not c.mn_ok) then '#me'
        when not c.contract_ok or not c.pledge_ok then '#clerk/docs'
        when not c.bank_ok or not c.mn_ok then '#me/list'
        else '#training'
      end as link_hash,
      case
        when c.hire_date is not null and c.hire_date between (v_today - 45) and (v_today + 30) and (not c.bank_ok or not c.mn_ok) then '入社手続き'
        when not c.contract_ok or not c.pledge_ok then '書類管理'
        when not c.bank_ok or not c.mn_ok then '登録状況'
        else '法定研修'
      end as link_label
    from combined c
    where (not c.contract_ok or not c.pledge_ok)
       or (not c.bank_ok or not c.mn_ok)
       or (coalesce(array_length(c.missing_trainings, 1), 0) > 0)
  )
  select
    coalesce(jsonb_agg(
      jsonb_build_object(
        'user_id', p.user_id,
        'name', p.display_name,
        'office', p.office,
        'hire_date', p.hire_date,
        'need_sign', p.need_sign,
        'need_me', p.need_me,
        'need_onboard', p.need_onboard,
        'need_training', p.need_training,
        'is_overdue', p.is_overdue,
        'badges', p.badges,
        'link_hash', p.link_hash,
        'link_label', p.link_label
      ) order by p.is_overdue desc, p.need_onboard desc, p.office, p.display_name
    ), '[]'::jsonb),
    count(*) filter (where p.need_sign)::int,
    count(*) filter (where p.need_me)::int,
    count(*) filter (where p.need_onboard)::int,
    count(*) filter (where p.need_training)::int,
    count(*) filter (where p.is_overdue)::int
  into v_soumu_items, v_cnt_sign, v_cnt_me, v_cnt_onboard, v_cnt_training, v_cnt_overdue
  from per_person p;

  return jsonb_build_object(
    'today', v_today,
    'fy', v_fy,
    'keiri', jsonb_build_object(
      'month_key', v_month,
      'months', v_months,
      'snapshot', v_snap,
      'payments', v_payments,
      'bank_balance', v_bank_bal,
      'unpaid_total', v_unpaid_total,
      'balance_diff', v_diff
    ),
    'soumu', jsonb_build_object(
      'total_people', jsonb_array_length(v_soumu_items),
      'counts', jsonb_build_object(
        'sign', v_cnt_sign,
        'me', v_cnt_me,
        'onboard', v_cnt_onboard,
        'training', v_cnt_training,
        'overdue', v_cnt_overdue
      ),
      'items', v_soumu_items
    )
  );
end;
$$;
revoke all on function public.soumu_keiri_board_get(text) from public, anon;
grant execute on function public.soumu_keiri_board_get(text) to authenticated;

-- 4. RPC: 納付済／未納付のワンタップ切り替え
create or replace function public.keiri_payment_toggle(p_id bigint, p_paid boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.keiri_monthly_payments;
begin
  if not public.board_can() then
    raise exception '権限がありません';
  end if;

  update public.keiri_monthly_payments
     set paid = coalesce(p_paid, false),
         paid_at = case when coalesce(p_paid, false) then now() else null end,
         updated_at = now()
   where id = p_id
   returning * into v_row;

  if not found then
    raise exception '対象の支払い項目が見つかりません';
  end if;

  return jsonb_build_object(
    'id', v_row.id,
    'month_key', v_row.month_key,
    'item_key', v_row.item_key,
    'paid', v_row.paid,
    'paid_at', v_row.paid_at
  );
end;
$$;
revoke all on function public.keiri_payment_toggle(bigint, boolean) from public, anon;
grant execute on function public.keiri_payment_toggle(bigint, boolean) to authenticated;
