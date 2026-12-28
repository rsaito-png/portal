-- 給与下準備（給与入力一覧・打刻漏れ集計・確定単価マスタ）
-- 権限：会長（is_chair）と事務（role = '事務'）のみ参照・更新可能。一般職員には一切見えない。
-- ※公開リポジトリのため、このSQLには職員の実名・単価などの実データを書かないこと。

create or replace function public.payroll_can()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(auth.role(), '') = 'service_role'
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
revoke all on function public.payroll_can() from public, anon;
grant execute on function public.payroll_can() to authenticated;

-- 1. 確定単価マスタ（前月踏襲が原則）
create table if not exists public.payroll_rate_master (
  id bigint generated always as identity primary key,
  staff_key text not null unique check (char_length(btrim(staff_key)) between 1 and 80),
  dakoku_staff_id text,
  user_id uuid references auth.users(id) on delete set null,
  chamu_staff_name text,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  pay_type text not null check (pay_type in ('fixed','hourly','hourly_band','executive','unpaid')),
  base_amount integer not null default 0 check (base_amount >= 0),
  band_rules jsonb,
  transport_mode text not null default 'none' check (transport_mode in ('per_day','actual','none')),
  transport_unit integer not null default 0 check (transport_unit >= 0),
  lunch_deduct_mode text not null default 'none' check (lunch_deduct_mode in ('none','chamu_shift')),
  lunch_unit integer not null default 300 check (lunch_unit >= 0),
  ignore_punches boolean not null default false,
  hire_date date,
  retire_date date,
  sort_order integer not null default 100,
  active boolean not null default true,
  notes text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
create index if not exists payroll_rate_master_dakoku on public.payroll_rate_master (dakoku_staff_id) where dakoku_staff_id is not null;
create index if not exists payroll_rate_master_user on public.payroll_rate_master (user_id) where user_id is not null;

-- 2. 単価変更履歴（追記専用）
create table if not exists public.payroll_rate_history (
  id bigint generated always as identity primary key,
  rate_id bigint references public.payroll_rate_master(id) on delete set null,
  staff_key text not null,
  display_name text not null,
  action text not null check (action in ('create','update','deactivate')),
  before_data jsonb,
  after_data jsonb not null,
  reason text not null check (char_length(btrim(reason)) > 0),
  changed_by uuid default auth.uid(),
  changed_by_name text,
  changed_at timestamptz not null default now()
);
create index if not exists payroll_rate_history_at on public.payroll_rate_history (changed_at desc);

-- 3. 月次調整（単価マスタ本体は上書きしない）
create table if not exists public.payroll_month_overrides (
  id bigint generated always as identity primary key,
  year_month text not null check (year_month ~ '^\d{4}-\d{2}$'),
  staff_key text not null references public.payroll_rate_master(staff_key) on delete cascade,
  transport_actual integer check (transport_actual is null or transport_actual >= 0),
  other_allowance integer not null default 0 check (other_allowance >= 0),
  prorate_override integer check (prorate_override is null or prorate_override >= 0),
  other_deduction integer not null default 0 check (other_deduction >= 0),
  memo text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  unique (year_month, staff_key)
);
create index if not exists payroll_month_overrides_ym on public.payroll_month_overrides (year_month);

-- RLS
alter table public.payroll_rate_master enable row level security;
alter table public.payroll_rate_history enable row level security;
alter table public.payroll_month_overrides enable row level security;

drop policy if exists prm_all on public.payroll_rate_master;
create policy prm_all on public.payroll_rate_master for all to authenticated
  using (public.payroll_can()) with check (public.payroll_can());

drop policy if exists prh_sel on public.payroll_rate_history;
create policy prh_sel on public.payroll_rate_history for select to authenticated
  using (public.payroll_can());
drop policy if exists prh_ins on public.payroll_rate_history;
create policy prh_ins on public.payroll_rate_history for insert to authenticated
  with check (public.payroll_can());

drop policy if exists pmo_all on public.payroll_month_overrides;
create policy pmo_all on public.payroll_month_overrides for all to authenticated
  using (public.payroll_can()) with check (public.payroll_can());

revoke all on public.payroll_rate_master, public.payroll_rate_history, public.payroll_month_overrides from public, anon, authenticated;
grant select, insert, update, delete on public.payroll_rate_master, public.payroll_month_overrides to authenticated;
grant select, insert on public.payroll_rate_history to authenticated;
grant usage on sequence public.payroll_rate_master_id_seq, public.payroll_rate_history_id_seq, public.payroll_month_overrides_id_seq to authenticated;

-- 補助：HH:MM を分に変換
create or replace function public.payroll_hhmm_min(p_t text)
returns integer
language sql
immutable
set search_path = public
as $$
  select case
    when p_t ~ '^\d{1,2}:\d{2}$' then split_part(p_t, ':', 1)::int * 60 + split_part(p_t, ':', 2)::int
    else null
  end;
$$;
revoke all on function public.payroll_hhmm_min(text) from public, anon, authenticated;

-- 4. 月次集計RPC（前月1日〜末日締め・翌月15日払い）
create or replace function public.payroll_month_summary(p_year integer, p_month integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_start date;
  v_end date;
  v_days_in_month integer;
  v_ym text;
  v_today date := (now() at time zone 'Asia/Tokyo')::date;
  v_miss_limit date;
  v_pay_base date;
  v_pay_prev date;
  v_pay_confirm boolean := false;
  v_pay_reason text := '';
  v_hol_name text;

  m record;
  ov record;
  d date;
  v_dow int;
  v_dow_ja text;
  v_in_service boolean;
  v_eff_start date;
  v_eff_end date;
  v_active_days int;
  v_is_prorated boolean;

  -- 打刻集計用
  v_work_days int;
  v_total_min int;
  v_band_totals jsonb;
  v_day_in timestamptz[];
  v_day_out timestamptz[];
  v_next_early_out timestamptz;
  v_n_in int;
  v_n_out int;
  v_pair_n int;
  v_i int;
  v_t_in timestamptz;
  v_t_out timestamptz;
  v_raw_min int;
  v_day_raw_min int;
  v_in_m int;
  v_out_m int;
  v_rule jsonb;
  v_r_start int;
  v_r_end int;
  v_r_rate int;
  v_r_label text;
  v_ov_min int;
  v_band_day_min jsonb;
  v_def_day_min int;
  v_def_rate int;
  v_bk text;
  v_bm int;
  v_fl int;
  v_base_est int;
  v_transport_est int;
  v_other_allow int;
  v_lunch_days int;
  v_lunch_est int;
  v_other_ded int;
  v_row_misses jsonb;
  v_has_punch boolean;
  v_scheduled boolean;
  v_shift_txt text;
  v_src_key text;
  v_todo_st text;

  v_rows jsonb := '[]'::jsonb;
  v_misses jsonb := '[]'::jsonb;
  v_rates jsonb := '[]'::jsonb;
  v_history jsonb := '[]'::jsonb;

  v_sum_base int := 0;
  v_sum_transport int := 0;
  v_sum_other_allow int := 0;
  v_sum_deduct int := 0;
  v_miss_count int := 0;
  v_miss_staff_count int := 0;
  v_row_had_miss boolean;
  v_staff_count int := 0;
  v_cnt_fixed int := 0;
  v_cnt_hourly int := 0;
  v_cnt_exec int := 0;
  v_cnt_unpaid int := 0;
begin
  if not public.payroll_can() then
    raise exception '会長と事務だけが利用できます';
  end if;
  if p_year is null or p_month is null or p_year < 2020 or p_year > 2100 or p_month < 1 or p_month > 12 then
    raise exception '対象年月の指定が正しくありません';
  end if;

  v_start := make_date(p_year, p_month, 1);
  v_end := (v_start + interval '1 month - 1 day')::date;
  v_days_in_month := extract(day from v_end)::int;
  v_ym := to_char(v_start, 'YYYY-MM');
  v_miss_limit := least(v_end, v_today - 1);

  -- 翌月15日の支払日判定（土日祝なら前営業日確認）
  v_pay_base := (v_start + interval '1 month')::date + 14;
  select h.name into v_hol_name from public.jp_holidays h where h.d = v_pay_base limit 1;
  if extract(dow from v_pay_base) in (0, 6) or v_hol_name is not null then
    v_pay_confirm := true;
    v_pay_reason := coalesce(v_hol_name, case when extract(dow from v_pay_base) = 0 then '日曜' else '土曜' end);
    v_pay_prev := v_pay_base - 1;
    while extract(dow from v_pay_prev) in (0, 6) or exists (select 1 from public.jp_holidays h where h.d = v_pay_prev) loop
      v_pay_prev := v_pay_prev - 1;
    end loop;
  else
    v_pay_prev := v_pay_base;
  end if;

  -- 単価マスタごとに集計
  for m in
    select * from public.payroll_rate_master
    where active or (retire_date is not null and retire_date >= v_start)
    order by sort_order, id
  loop
    select * into ov from public.payroll_month_overrides
    where year_month = v_ym and staff_key = m.staff_key;

    v_in_service := true;
    if m.hire_date is not null and m.hire_date > v_end then v_in_service := false; end if;
    if m.retire_date is not null and m.retire_date < v_start then v_in_service := false; end if;

    v_eff_start := greatest(v_start, coalesce(m.hire_date, v_start));
    v_eff_end := least(v_end, coalesce(m.retire_date, v_end));
    v_active_days := case when v_in_service then (v_eff_end - v_eff_start + 1) else 0 end;
    v_is_prorated := v_in_service and (v_eff_start > v_start or v_eff_end < v_end);

    v_work_days := 0;
    v_total_min := 0;
    v_band_totals := '{}'::jsonb;
    v_row_misses := '[]'::jsonb;
    v_row_had_miss := false;

    -- 打刻集計（ignore_punches でなく dakoku_staff_id がある人）
    if v_in_service and not m.ignore_punches and nullif(btrim(coalesce(m.dakoku_staff_id, '')), '') is not null then
      -- 既定単価を band_rules から取得
      v_def_rate := m.base_amount;
      if m.pay_type = 'hourly_band' and jsonb_typeof(m.band_rules) = 'array' then
        for v_rule in select * from jsonb_array_elements(m.band_rules) loop
          if coalesce((v_rule->>'default')::boolean, false) then
            v_def_rate := coalesce((v_rule->>'rate')::int, m.base_amount);
          end if;
        end loop;
      end if;

      d := v_eff_start;
      while d <= v_eff_end loop
        select coalesce(array_agg(punched_at order by punched_at), '{}')
          into v_day_in
          from public.dakoku_punches
         where staff_id = m.dakoku_staff_id
           and kind = '出勤'
           and (punched_at at time zone 'Asia/Tokyo')::date = d;

        select coalesce(array_agg(punched_at order by punched_at), '{}')
          into v_day_out
          from public.dakoku_punches
         where staff_id = m.dakoku_staff_id
           and kind = '退勤'
           and (punched_at at time zone 'Asia/Tokyo')::date = d
           and not (
             -- 前日深夜の退勤（00:00〜04:59）で前日に未対の出勤がある場合は前日側で処理
             extract(hour from (punched_at at time zone 'Asia/Tokyo')) < 5
             and exists (
               select 1 from public.dakoku_punches pprev
                where pprev.staff_id = m.dakoku_staff_id and pprev.kind = '出勤'
                  and (pprev.punched_at at time zone 'Asia/Tokyo')::date = d - 1
             )
             and not exists (
               select 1 from public.dakoku_punches pprev2
                where pprev2.staff_id = m.dakoku_staff_id and pprev2.kind = '退勤'
                  and (pprev2.punched_at at time zone 'Asia/Tokyo')::date = d - 1
                  and pprev2.punched_at > (
                    select max(pp3.punched_at) from public.dakoku_punches pp3
                     where pp3.staff_id = m.dakoku_staff_id and pp3.kind = '出勤'
                       and (pp3.punched_at at time zone 'Asia/Tokyo')::date = d - 1
                  )
             )
           );

        v_n_in := coalesce(array_length(v_day_in, 1), 0);
        v_n_out := coalesce(array_length(v_day_out, 1), 0);
        v_has_punch := (v_n_in > 0 or v_n_out > 0);

        -- 翌日0:00〜4:59の退勤があれば日付跨ぎペア候補
        v_next_early_out := null;
        if v_n_in > v_n_out then
          select min(punched_at) into v_next_early_out
            from public.dakoku_punches
           where staff_id = m.dakoku_staff_id
             and kind = '退勤'
             and (punched_at at time zone 'Asia/Tokyo')::date = d + 1
             and extract(hour from (punched_at at time zone 'Asia/Tokyo')) < 5;
          if v_next_early_out is not null then
            v_day_out := array_append(v_day_out, v_next_early_out);
            v_n_out := v_n_out + 1;
          end if;
        end if;

        if v_has_punch then
          v_work_days := v_work_days + 1;
        end if;

        -- ①出勤のみ / ②退勤のみ
        if v_n_in > v_n_out and d <= v_miss_limit then
          v_src_key := 'payroll:miss:' || v_ym || ':' || m.staff_key || ':' || to_char(d, 'YYYY-MM-DD') || ':in_only';
          select status into v_todo_st from public.staff_todo where source_key = v_src_key order by id desc limit 1;
          v_row_misses := v_row_misses || jsonb_build_object(
            'staff_key', m.staff_key, 'user_id', m.user_id, 'staff_name', m.display_name,
            'date', to_char(d, 'YYYY-MM-DD'), 'kind', 'in_only', 'label', '出勤のみ',
            'detail', '出勤 ' || to_char(v_day_in[v_n_in] at time zone 'Asia/Tokyo', 'HH24:MI') || ' ／ 退勤 —',
            'todo_status', v_todo_st
          );
          v_row_had_miss := true;
        elsif v_n_out > v_n_in and d <= v_miss_limit then
          v_src_key := 'payroll:miss:' || v_ym || ':' || m.staff_key || ':' || to_char(d, 'YYYY-MM-DD') || ':out_only';
          select status into v_todo_st from public.staff_todo where source_key = v_src_key order by id desc limit 1;
          v_row_misses := v_row_misses || jsonb_build_object(
            'staff_key', m.staff_key, 'user_id', m.user_id, 'staff_name', m.display_name,
            'date', to_char(d, 'YYYY-MM-DD'), 'kind', 'out_only', 'label', '退勤のみ',
            'detail', '出勤 — ／ 退勤 ' || to_char(v_day_out[v_n_out] at time zone 'Asia/Tokyo', 'HH24:MI'),
            'todo_status', v_todo_st
          );
          v_row_had_miss := true;
        end if;

        -- ペアになった勤務時間を日次集計（15分切り捨て・休憩控除なし）
        v_pair_n := least(v_n_in, v_n_out);
        v_day_raw_min := 0;
        v_band_day_min := '{}'::jsonb;
        v_def_day_min := 0;

        for v_i in 1..v_pair_n loop
          v_t_in := v_day_in[v_i];
          v_t_out := v_day_out[v_i];
          v_raw_min := greatest(0, floor(extract(epoch from (v_t_out - v_t_in)) / 60)::int);

          -- ④長時間（14h超）または日付跨ぎ
          if (v_raw_min > 840 or (v_t_out at time zone 'Asia/Tokyo')::date > d) and d <= v_miss_limit then
            v_src_key := 'payroll:miss:' || v_ym || ':' || m.staff_key || ':' || to_char(d, 'YYYY-MM-DD') || ':overlong';
            select status into v_todo_st from public.staff_todo where source_key = v_src_key order by id desc limit 1;
            v_row_misses := v_row_misses || jsonb_build_object(
              'staff_key', m.staff_key, 'user_id', m.user_id, 'staff_name', m.display_name,
              'date', to_char(d, 'YYYY-MM-DD'), 'kind', 'overlong', 'label', '長時間・日付跨ぎ',
              'detail', '出勤 ' || to_char(v_t_in at time zone 'Asia/Tokyo', 'HH24:MI') || ' ／ 退勤 ' ||
                case when (v_t_out at time zone 'Asia/Tokyo')::date > d then '翌' else '' end ||
                to_char(v_t_out at time zone 'Asia/Tokyo', 'HH24:MI'),
              'todo_status', v_todo_st
            );
            v_row_had_miss := true;
          end if;

          if m.pay_type = 'hourly_band' and jsonb_typeof(m.band_rules) = 'array' then
            v_in_m := extract(hour from (v_t_in at time zone 'Asia/Tokyo'))::int * 60 + extract(minute from (v_t_in at time zone 'Asia/Tokyo'))::int;
            v_out_m := v_in_m + v_raw_min;
            v_ov_min := 0;
            for v_rule in select * from jsonb_array_elements(m.band_rules) loop
              if not coalesce((v_rule->>'default')::boolean, false) then
                v_r_start := public.payroll_hhmm_min(v_rule->>'start');
                v_r_end := public.payroll_hhmm_min(v_rule->>'end');
                v_r_label := (v_rule->>'start') || '-' || (v_rule->>'end');
                if v_r_start is not null and v_r_end is not null and v_r_end > v_r_start then
                  v_bm := greatest(0, least(v_out_m, v_r_end) - greatest(v_in_m, v_r_start));
                  v_ov_min := v_ov_min + v_bm;
                  v_band_day_min := jsonb_set(
                    v_band_day_min,
                    array[v_r_label],
                    to_jsonb(coalesce((v_band_day_min->>v_r_label)::int, 0) + v_bm)
                  );
                end if;
              end if;
            end loop;
            v_def_day_min := v_def_day_min + greatest(0, v_raw_min - v_ov_min);
          else
            v_day_raw_min := v_day_raw_min + v_raw_min;
          end if;
        end loop;

        if m.pay_type = 'hourly_band' and jsonb_typeof(m.band_rules) = 'array' then
          for v_bk in select jsonb_object_keys(v_band_day_min) loop
            v_fl := (coalesce((v_band_day_min->>v_bk)::int, 0) / 15) * 15;
            v_band_totals := jsonb_set(v_band_totals, array[v_bk], to_jsonb(coalesce((v_band_totals->>v_bk)::int, 0) + v_fl));
            v_total_min := v_total_min + v_fl;
          end loop;
          v_fl := (v_def_day_min / 15) * 15;
          if v_fl > 0 then
            v_band_totals := jsonb_set(v_band_totals, array['その他'], to_jsonb(coalesce((v_band_totals->>'その他')::int, 0) + v_fl));
            v_total_min := v_total_min + v_fl;
          end if;
        elsif v_day_raw_min > 0 then
          v_total_min := v_total_min + (v_day_raw_min / 15) * 15;
        end if;

        -- ③シフトあり未打刻（レオシフト登録があり、休みでないのに打刻なし）
        if not v_has_punch and m.user_id is not null and d <= v_miss_limit then
          v_dow := extract(dow from d)::int;
          v_scheduled := false;
          v_shift_txt := '';
          if not exists (
            select 1 from public.staff_shift_day sd
             where sd.user_id = m.user_id and sd.day = d and sd.kind = '休み'
          ) then
            select to_char(sd.start_time, 'HH24:MI') || '〜' || to_char(sd.end_time, 'HH24:MI')
              into v_shift_txt
              from public.staff_shift_day sd
             where sd.user_id = m.user_id and sd.day = d and sd.kind in ('追加','時間変更')
             limit 1;
            if v_shift_txt is not null then
              v_scheduled := true;
            else
              select to_char(sb.start_time, 'HH24:MI') || '〜' || to_char(sb.end_time, 'HH24:MI')
                into v_shift_txt
                from public.staff_shift_base sb
               where sb.user_id = m.user_id and sb.dow = v_dow
               limit 1;
              if v_shift_txt is not null then
                v_scheduled := true;
              end if;
            end if;
          end if;

          if v_scheduled then
            v_src_key := 'payroll:miss:' || v_ym || ':' || m.staff_key || ':' || to_char(d, 'YYYY-MM-DD') || ':shift_no_punch';
            select status into v_todo_st from public.staff_todo where source_key = v_src_key order by id desc limit 1;
            v_row_misses := v_row_misses || jsonb_build_object(
              'staff_key', m.staff_key, 'user_id', m.user_id, 'staff_name', m.display_name,
              'date', to_char(d, 'YYYY-MM-DD'), 'kind', 'shift_no_punch', 'label', 'シフトあり未打刻',
              'detail', 'シフト ' || v_shift_txt,
              'todo_status', v_todo_st
            );
            v_row_had_miss := true;
          end if;
        end if;

        d := d + 1;
      end loop;
    end if;

    -- 茶夢配置表の出勤日数（昼食代控除用・レオシフトは使わない）
    v_lunch_days := 0;
    if v_in_service and m.lunch_deduct_mode = 'chamu_shift' and nullif(btrim(coalesce(m.chamu_staff_name, '')), '') is not null then
      d := v_eff_start;
      while d <= v_eff_end loop
        v_dow := extract(dow from d)::int;
        v_dow_ja := (array['日','月','火','水','木','金','土'])[v_dow + 1];
        if v_dow between 1 and 5
           and not exists (select 1 from public.chamu_closed_days cd where cd.closed_date = d)
           and exists (select 1 from public.chamu_shift cs where cs.dow = v_dow_ja and cs.staff_name = m.chamu_staff_name)
        then
          v_lunch_days := v_lunch_days + 1;
        end if;
        d := d + 1;
      end loop;
      if m.ignore_punches then
        v_work_days := v_lunch_days;
      end if;
    end if;

    -- 基本支給額目安の計算
    if not v_in_service or m.pay_type = 'unpaid' then
      v_base_est := 0;
    elsif ov.prorate_override is not null then
      v_base_est := ov.prorate_override;
    elsif m.pay_type in ('fixed', 'executive') then
      if v_is_prorated then
        v_base_est := round(m.base_amount::numeric * v_active_days / v_days_in_month)::int;
      else
        v_base_est := m.base_amount;
      end if;
    elsif m.pay_type = 'hourly' then
      v_base_est := floor(v_total_min::numeric * m.base_amount / 60)::int;
    elsif m.pay_type = 'hourly_band' then
      v_base_est := 0;
      if jsonb_typeof(m.band_rules) = 'array' then
        for v_rule in select * from jsonb_array_elements(m.band_rules) loop
          v_r_rate := coalesce((v_rule->>'rate')::int, m.base_amount);
          if coalesce((v_rule->>'default')::boolean, false) then
            v_bm := coalesce((v_band_totals->>'その他')::int, 0);
          else
            v_r_label := (v_rule->>'start') || '-' || (v_rule->>'end');
            v_bm := coalesce((v_band_totals->>v_r_label)::int, 0);
          end if;
          v_base_est := v_base_est + floor(v_bm::numeric * v_r_rate / 60)::int;
        end loop;
      else
        v_base_est := floor(v_total_min::numeric * m.base_amount / 60)::int;
      end if;
    else
      v_base_est := 0;
    end if;

    -- 交通費
    if not v_in_service then
      v_transport_est := 0;
    elsif m.transport_mode = 'per_day' then
      v_transport_est := m.transport_unit * v_work_days;
    elsif m.transport_mode = 'actual' then
      v_transport_est := coalesce(ov.transport_actual, 0);
    else
      v_transport_est := 0;
    end if;

    v_other_allow := coalesce(ov.other_allowance, 0);
    v_lunch_est := case when v_in_service and m.lunch_deduct_mode = 'chamu_shift' then m.lunch_unit * v_lunch_days else 0 end;
    v_other_ded := coalesce(ov.other_deduction, 0);

    -- KPI集計
    v_staff_count := v_staff_count + 1;
    if m.pay_type = 'fixed' then v_cnt_fixed := v_cnt_fixed + 1;
    elsif m.pay_type in ('hourly','hourly_band') then v_cnt_hourly := v_cnt_hourly + 1;
    elsif m.pay_type = 'executive' then v_cnt_exec := v_cnt_exec + 1;
    else v_cnt_unpaid := v_cnt_unpaid + 1;
    end if;

    v_sum_base := v_sum_base + v_base_est;
    v_sum_transport := v_sum_transport + v_transport_est;
    v_sum_other_allow := v_sum_other_allow + v_other_allow;
    v_sum_deduct := v_sum_deduct + v_lunch_est + v_other_ded;
    v_miss_count := v_miss_count + jsonb_array_length(v_row_misses);
    if v_row_had_miss then v_miss_staff_count := v_miss_staff_count + 1; end if;
    v_misses := v_misses || v_row_misses;

    v_rows := v_rows || jsonb_build_object(
      'id', m.id,
      'staff_key', m.staff_key,
      'dakoku_staff_id', m.dakoku_staff_id,
      'user_id', m.user_id,
      'display_name', m.display_name,
      'pay_type', m.pay_type,
      'base_amount', m.base_amount,
      'band_rules', m.band_rules,
      'transport_mode', m.transport_mode,
      'transport_unit', m.transport_unit,
      'lunch_deduct_mode', m.lunch_deduct_mode,
      'lunch_unit', m.lunch_unit,
      'ignore_punches', m.ignore_punches,
      'hire_date', m.hire_date,
      'retire_date', m.retire_date,
      'in_service', v_in_service,
      'is_prorated', v_is_prorated,
      'active_days', v_active_days,
      'days_in_month', v_days_in_month,
      'work_days', v_work_days,
      'lunch_days', v_lunch_days,
      'total_minutes', v_total_min,
      'band_minutes', v_band_totals,
      'base_estimate', v_base_est,
      'transport_estimate', v_transport_est,
      'other_allowance', v_other_allow,
      'lunch_deduction', v_lunch_est,
      'other_deduction', v_other_ded,
      'total_deduction', v_lunch_est + v_other_ded,
      'net_estimate', v_base_est + v_transport_est + v_other_allow - (v_lunch_est + v_other_ded),
      'master_notes', m.notes,
      'month_memo', coalesce(ov.memo, ''),
      'override', case when ov.id is not null then jsonb_build_object(
        'transport_actual', ov.transport_actual,
        'other_allowance', ov.other_allowance,
        'prorate_override', ov.prorate_override,
        'other_deduction', ov.other_deduction,
        'memo', ov.memo
      ) else null end,
      'misses', v_row_misses
    );
  end loop;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.sort_order, r.id), '[]'::jsonb)
    into v_rates
    from public.payroll_rate_master r;

  select coalesce(jsonb_agg(to_jsonb(h) order by h.changed_at desc, h.id desc), '[]'::jsonb)
    into v_history
    from (select * from public.payroll_rate_history order by changed_at desc, id desc limit 30) h;

  return jsonb_build_object(
    'year', p_year,
    'month', p_month,
    'year_month', v_ym,
    'period_start', to_char(v_start, 'YYYY-MM-DD'),
    'period_end', to_char(v_end, 'YYYY-MM-DD'),
    'pay_date', to_char(v_pay_base, 'YYYY-MM-DD'),
    'pay_date_prev_biz', to_char(v_pay_prev, 'YYYY-MM-DD'),
    'pay_date_needs_confirm', v_pay_confirm,
    'pay_date_reason', v_pay_reason,
    'generated_at', to_char(now() at time zone 'Asia/Tokyo', 'MM/DD HH24:MI'),
    'kpi', jsonb_build_object(
      'staff_count', v_staff_count,
      'cnt_fixed', v_cnt_fixed,
      'cnt_hourly', v_cnt_hourly,
      'cnt_exec', v_cnt_exec,
      'cnt_unpaid', v_cnt_unpaid,
      'miss_count', v_miss_count,
      'miss_staff_count', v_miss_staff_count,
      'sum_base', v_sum_base,
      'sum_transport', v_sum_transport,
      'sum_other_allowance', v_sum_other_allow,
      'sum_deduction', v_sum_deduct,
      'sum_net', v_sum_base + v_sum_transport + v_sum_other_allow - v_sum_deduct
    ),
    'misses', v_misses,
    'rows', v_rows,
    'rates', v_rates,
    'history', v_history
  );
end;
$$;
revoke all on function public.payroll_month_summary(integer, integer) from public, anon;
grant execute on function public.payroll_month_summary(integer, integer) to authenticated;

-- 5. 月次調整の保存RPC（単価マスタ本体は上書きしない）
create or replace function public.payroll_save_override(
  p_year_month text,
  p_staff_key text,
  p_transport_actual integer,
  p_other_allowance integer,
  p_prorate_override integer,
  p_other_deduction integer,
  p_memo text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.payroll_can() then
    raise exception '会長と事務だけが利用できます';
  end if;
  if coalesce(p_year_month, '') !~ '^\d{4}-\d{2}$' then
    raise exception '対象月の形式が正しくありません';
  end if;

  insert into public.payroll_month_overrides (
    year_month, staff_key, transport_actual, other_allowance, prorate_override, other_deduction, memo, updated_at, updated_by
  ) values (
    p_year_month,
    p_staff_key,
    p_transport_actual,
    greatest(0, coalesce(p_other_allowance, 0)),
    p_prorate_override,
    greatest(0, coalesce(p_other_deduction, 0)),
    coalesce(p_memo, ''),
    now(),
    auth.uid()
  )
  on conflict (year_month, staff_key) do update set
    transport_actual = excluded.transport_actual,
    other_allowance = excluded.other_allowance,
    prorate_override = excluded.prorate_override,
    other_deduction = excluded.other_deduction,
    memo = excluded.memo,
    updated_at = now(),
    updated_by = auth.uid();

  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.payroll_save_override(text, text, integer, integer, integer, integer, text) from public, anon;
grant execute on function public.payroll_save_override(text, text, integer, integer, integer, integer, text) to authenticated;

-- 6. 確定単価マスタの登録・更新RPC（変更履歴を必ず記録）
create or replace function public.payroll_save_rate(
  p_id bigint,
  p_data jsonb,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  v_before public.payroll_rate_master;
  v_after public.payroll_rate_master;
  v_actor text;
  v_action text;
begin
  if not public.payroll_can() then
    raise exception '会長と事務だけが利用できます';
  end if;
  if v_reason = '' then
    raise exception '変更理由を入力してください';
  end if;

  select coalesce(nullif(full_name, ''), nikki_name, '管理者')
    into v_actor
    from public.staff_profiles
   where user_id = auth.uid()
   limit 1;

  if p_id is null then
    v_action := 'create';
    insert into public.payroll_rate_master (
      staff_key, dakoku_staff_id, user_id, chamu_staff_name, display_name,
      pay_type, base_amount, band_rules, transport_mode, transport_unit,
      lunch_deduct_mode, lunch_unit, ignore_punches, hire_date, retire_date,
      sort_order, active, notes, updated_at, updated_by
    ) values (
      btrim(p_data->>'staff_key'),
      nullif(btrim(coalesce(p_data->>'dakoku_staff_id', '')), ''),
      nullif(btrim(coalesce(p_data->>'user_id', '')), '')::uuid,
      nullif(btrim(coalesce(p_data->>'chamu_staff_name', '')), ''),
      btrim(p_data->>'display_name'),
      p_data->>'pay_type',
      greatest(0, coalesce((p_data->>'base_amount')::int, 0)),
      case when p_data ? 'band_rules' and jsonb_typeof(p_data->'band_rules') = 'array' then p_data->'band_rules' else null end,
      coalesce(p_data->>'transport_mode', 'none'),
      greatest(0, coalesce((p_data->>'transport_unit')::int, 0)),
      coalesce(p_data->>'lunch_deduct_mode', 'none'),
      greatest(0, coalesce((p_data->>'lunch_unit')::int, 300)),
      coalesce((p_data->>'ignore_punches')::boolean, false),
      nullif(btrim(coalesce(p_data->>'hire_date', '')), '')::date,
      nullif(btrim(coalesce(p_data->>'retire_date', '')), '')::date,
      coalesce((p_data->>'sort_order')::int, 100),
      coalesce((p_data->>'active')::boolean, true),
      coalesce(p_data->>'notes', ''),
      now(),
      auth.uid()
    ) returning * into v_after;

    insert into public.payroll_rate_history (rate_id, staff_key, display_name, action, before_data, after_data, reason, changed_by, changed_by_name)
    values (v_after.id, v_after.staff_key, v_after.display_name, v_action, null, to_jsonb(v_after), v_reason, auth.uid(), coalesce(v_actor, '管理者'));
  else
    select * into v_before from public.payroll_rate_master where id = p_id;
    if not found then
      raise exception '対象の単価レコードが見つかりません';
    end if;

    update public.payroll_rate_master set
      display_name = coalesce(nullif(btrim(p_data->>'display_name'), ''), display_name),
      pay_type = coalesce(p_data->>'pay_type', pay_type),
      base_amount = greatest(0, coalesce((p_data->>'base_amount')::int, base_amount)),
      band_rules = case when p_data ? 'band_rules' then (case when jsonb_typeof(p_data->'band_rules') = 'array' then p_data->'band_rules' else null end) else band_rules end,
      transport_mode = coalesce(p_data->>'transport_mode', transport_mode),
      transport_unit = greatest(0, coalesce((p_data->>'transport_unit')::int, transport_unit)),
      lunch_deduct_mode = coalesce(p_data->>'lunch_deduct_mode', lunch_deduct_mode),
      lunch_unit = greatest(0, coalesce((p_data->>'lunch_unit')::int, lunch_unit)),
      ignore_punches = coalesce((p_data->>'ignore_punches')::boolean, ignore_punches),
      hire_date = case when p_data ? 'hire_date' then nullif(btrim(coalesce(p_data->>'hire_date', '')), '')::date else hire_date end,
      retire_date = case when p_data ? 'retire_date' then nullif(btrim(coalesce(p_data->>'retire_date', '')), '')::date else retire_date end,
      active = coalesce((p_data->>'active')::boolean, active),
      notes = case when p_data ? 'notes' then coalesce(p_data->>'notes', '') else notes end,
      updated_at = now(),
      updated_by = auth.uid()
    where id = p_id
    returning * into v_after;

    v_action := case when v_before.active and not v_after.active then 'deactivate' else 'update' end;
    insert into public.payroll_rate_history (rate_id, staff_key, display_name, action, before_data, after_data, reason, changed_by, changed_by_name)
    values (v_after.id, v_after.staff_key, v_after.display_name, v_action, to_jsonb(v_before), to_jsonb(v_after), v_reason, auth.uid(), coalesce(v_actor, '管理者'));
  end if;

  return jsonb_build_object('ok', true, 'id', v_after.id);
end;
$$;
revoke all on function public.payroll_save_rate(bigint, jsonb, text) from public, anon;
grant execute on function public.payroll_save_rate(bigint, jsonb, text) to authenticated;

-- 7. 打刻漏れを「私への依頼（staff_todo）」へ重複なしで起票するRPC
create or replace function public.payroll_send_miss_todos(
  p_year integer,
  p_month integer,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ym text := to_char(make_date(p_year, p_month, 1), 'YYYY-MM');
  v_item jsonb;
  v_staff_key text;
  v_uid uuid;
  v_date text;
  v_d date;
  v_kind text;
  v_kind_ja text;
  v_src_key text;
  v_title text;
  v_office text;
  v_inserted int := 0;
  v_skipped int := 0;
  v_no_user int := 0;
  v_due date := ((now() at time zone 'Asia/Tokyo')::date + 3);
begin
  if not public.payroll_can() then
    raise exception '会長と事務だけが利用できます';
  end if;
  if jsonb_typeof(p_items) <> 'array' then
    raise exception '送信対象が配列ではありません';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_staff_key := btrim(coalesce(v_item->>'staff_key', ''));
    v_date := btrim(coalesce(v_item->>'date', ''));
    v_kind := btrim(coalesce(v_item->>'kind', ''));
    if v_staff_key = '' or v_date !~ '^\d{4}-\d{2}-\d{2}$' or v_kind = '' then
      continue;
    end if;

    v_uid := nullif(btrim(coalesce(v_item->>'user_id', '')), '')::uuid;
    if v_uid is null then
      select user_id into v_uid from public.payroll_rate_master where staff_key = v_staff_key limit 1;
    end if;
    if v_uid is null then
      v_no_user := v_no_user + 1;
      continue;
    end if;

    v_d := v_date::date;
    v_kind_ja := case v_kind
      when 'in_only' then '出勤のみ'
      when 'out_only' then '退勤のみ'
      when 'shift_no_punch' then '未打刻'
      when 'overlong' then '長時間・日付跨ぎ'
      else coalesce(nullif(v_item->>'label', ''), '打刻漏れ')
    end;

    v_src_key := 'payroll:miss:' || v_ym || ':' || v_staff_key || ':' || v_date || ':' || v_kind;
    if exists (select 1 from public.staff_todo where source_key = v_src_key and status <> 'done') then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    select office into v_office from public.staff_profiles where user_id = v_uid limit 1;
    v_title := extract(month from v_d)::int || '月' || extract(day from v_d)::int || '日の打刻が漏れています（' || v_kind_ja || '）。実際の出退勤時刻をご確認のうえ、ポータルから打刻修正申請をお願いします。';

    insert into public.staff_todo (assignee, title, status, due, link, office, source_key, created_by)
    values (v_uid, v_title, 'open', v_due, '#dakoku', v_office, v_src_key, auth.uid())
    on conflict do nothing;

    v_inserted := v_inserted + 1;
  end loop;

  return jsonb_build_object('ok', true, 'inserted', v_inserted, 'skipped', v_skipped, 'no_user', v_no_user);
end;
$$;
revoke all on function public.payroll_send_miss_todos(integer, integer, jsonb) from public, anon;
grant execute on function public.payroll_send_miss_todos(integer, integer, jsonb) to authenticated;

notify pgrst, 'reload schema';
