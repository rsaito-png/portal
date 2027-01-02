-- あや先生の時間の貯金。見るのは中村友香と中村文。直すのは中村友香だけ。
-- このSQLは見本の報告用。実行しない。
create table if not exists public.leo_aya_bank (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('saved', 'side', 'obon')),
  day_label text not null default '',
  time_label text not null default '',
  digest text not null default '',
  sort_no int not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.leo_aya_bank enable row level security;

create or replace function public.leo_aya_bank_can_read() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from staff_profiles
    where user_id = auth.uid()
      and replace(replace(coalesce(full_name, ''), '　', ''), ' ', '') in ('中村友香', '中村文')
  );
$$;

create or replace function public.leo_aya_bank_can_edit() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from staff_profiles
    where user_id = auth.uid()
      and replace(replace(coalesce(full_name, ''), '　', ''), ' ', '') = '中村友香'
  );
$$;

drop policy if exists leo_aya_bank_read on public.leo_aya_bank;
create policy leo_aya_bank_read on public.leo_aya_bank
  for select to authenticated
  using (public.leo_aya_bank_can_read());

drop policy if exists leo_aya_bank_edit on public.leo_aya_bank;
create policy leo_aya_bank_edit on public.leo_aya_bank
  for all to authenticated
  using (public.leo_aya_bank_can_edit())
  with check (public.leo_aya_bank_can_edit());
