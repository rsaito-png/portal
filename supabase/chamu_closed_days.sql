-- 茶夢の休業日。休業日にした日は、日誌一覧の未記録（記録漏れ）に数えない。再実行できる。
create table if not exists public.chamu_closed_days (
  closed_date date primary key,
  note text check (note is null or char_length(note) <= 200),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

alter table public.chamu_closed_days enable row level security;
drop policy if exists chamu_closed_rw on public.chamu_closed_days;
create policy chamu_closed_rw on public.chamu_closed_days for all to authenticated
  using (public.chamu_can()) with check (public.chamu_can());
revoke all on public.chamu_closed_days from anon, authenticated, public;
grant select, insert, update, delete on public.chamu_closed_days to authenticated;

comment on table public.chamu_closed_days is '茶夢（生活介護）の休業日。1日1行。この日は日誌一覧の未記録に数えない。日誌（chamu_journal）とは別の表なので、日誌の保存・献立・転記には影響しない。';

notify pgrst, 'reload schema';
