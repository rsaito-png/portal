-- 請求・上限管理の担当フラグ（2026-12-04）。
-- role「事務」とは別。経理・口座・マイナンバー・職員編集・全事業所の管理権限は付かない。
-- 画面は請求と上限管理（および金斗雲の実績集計）に限る。再実行できる。

alter table public.staff_profiles
  add column if not exists billing boolean not null default false;
comment on column public.staff_profiles.billing is '請求・上限管理の担当。role「事務」（法人事務）とは別。経理や職員の口座・マイナンバーは見えない。';

create or replace function public.can_seikyu() returns boolean
language sql stable security definer set search_path = public as $$
  -- フラグだけの判定。can_manage / can_bill を入れない（他事業所の管理者へ金斗雲の利用者を広げないため）
  select coalesce(
    exists (
      select 1 from public.staff_profiles
      where user_id = auth.uid() and active and billing
    ),
    false)
$$;
revoke all on function public.can_seikyu() from public, anon;
grant execute on function public.can_seikyu() to authenticated;

-- 上限管理 受付所（発行・確定などの関数もこの判定を見る）
create or replace function public.leo_jg_staff() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce(public.can_manage_for('レオ') or public.is_chair() or public.can_seikyu(), false) $$;
grant execute on function public.leo_jg_staff() to authenticated;

-- 茶夢の請求CSV（記録の chamu_can は広げない）
create or replace function public.chamu_can_bill()
returns boolean
language sql
stable
set search_path to public
as $$
  select coalesce(
    public.is_chair()
    or public.bp_is_corp_admin()
    or exists (
      select 1 from public.staff_profiles
      where user_id = auth.uid()
        and active
        and (
          role = '事務'
          or (office = '茶夢' and duty = '管理者')
          or billing
        )
    ),
    false)
$$;
revoke all on function public.chamu_can_bill() from public, anon;
grant execute on function public.chamu_can_bill() to authenticated;

-- レオ：上限管理と児童マスタ（請求・管理票に必要）。実費請求（leo_jippi）は広げない。
drop policy if exists jogan_amount_seikyu on public.leo_jogan_amount;
create policy jogan_amount_seikyu on public.leo_jogan_amount
  for all to authenticated using (public.can_seikyu()) with check (public.can_seikyu());
drop policy if exists jogan_master_seikyu on public.leo_jogan_master;
create policy jogan_master_seikyu on public.leo_jogan_master
  for all to authenticated using (public.can_seikyu()) with check (public.can_seikyu());
drop policy if exists lch_seikyu on public.leo_children;
create policy lch_seikyu on public.leo_children
  for select to authenticated using (public.can_seikyu());

-- 金斗雲：請求に必要な表だけ。訪問記録の書き換えは不可（読み取りのみ）。集計表は作り直せる。
drop policy if exists kin_user_seikyu on public.kin_user;
create policy kin_user_seikyu on public.kin_user
  for select to authenticated using (public.can_seikyu());
drop policy if exists kin_supply_seikyu on public.kin_supply;
create policy kin_supply_seikyu on public.kin_supply
  for select to authenticated using (public.can_seikyu());
drop policy if exists kin_office_setting_seikyu on public.kin_office_setting;
create policy kin_office_setting_seikyu on public.kin_office_setting
  for select to authenticated using (public.can_seikyu());
drop policy if exists kin_service_code_seikyu on public.kin_service_code;
create policy kin_service_code_seikyu on public.kin_service_code
  for select to authenticated using (public.can_seikyu());
drop policy if exists kin_visit_seikyu on public.kin_visit;
create policy kin_visit_seikyu on public.kin_visit
  for select to authenticated using (public.can_seikyu());
drop policy if exists kin_jisseki_line_seikyu on public.kin_jisseki_line;
create policy kin_jisseki_line_seikyu on public.kin_jisseki_line
  for all to authenticated using (public.can_seikyu()) with check (public.can_seikyu());
drop policy if exists kin_jisseki_month_seikyu on public.kin_jisseki_month;
create policy kin_jisseki_month_seikyu on public.kin_jisseki_month
  for all to authenticated using (public.can_seikyu()) with check (public.can_seikyu());

-- 茶夢：請求CSVの入力（設定・利用者・実績）を読む。日誌・個別支援計画・勤務は開けない。
drop policy if exists chamu_set_read_seikyu on public.chamu_billing_settings;
create policy chamu_set_read_seikyu on public.chamu_billing_settings
  for select to authenticated using (public.chamu_can_bill());
drop policy if exists chamu_users_seikyu on public.chamu_users;
create policy chamu_users_seikyu on public.chamu_users
  for select to authenticated using (public.chamu_can_bill());
drop policy if exists chamu_record_seikyu on public.chamu_service_records;
create policy chamu_record_seikyu on public.chamu_service_records
  for select to authenticated using (public.chamu_can_bill());

-- 上限管理の一覧（#leo/jogan_list）。請求担当も進捗を見られるようにする。
drop policy if exists leo_jg_kanri_seikyu on public.leo_jg_kanri;
create policy leo_jg_kanri_seikyu on public.leo_jg_kanri
  for all to authenticated using (public.can_seikyu()) with check (public.can_seikyu());
drop policy if exists leo_jg_kanri_month_seikyu on public.leo_jg_kanri_month;
create policy leo_jg_kanri_month_seikyu on public.leo_jg_kanri_month
  for all to authenticated using (public.can_seikyu()) with check (public.can_seikyu());

-- 一覧の在籍判定（left_on）に使う。読むだけ。
drop policy if exists lci_seikyu on public.leo_child_info;
create policy lci_seikyu on public.leo_child_info
  for select to authenticated using (public.can_seikyu());
