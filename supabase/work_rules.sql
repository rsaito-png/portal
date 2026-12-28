-- 就業規則など社内規程の本文を置く表。ログインした職員（staff_profiles で有効）だけが読める。
-- 本文は会社の機密文書（就業規則 第1条）なので、公開リポジトリには入れず、本番DBにだけ入れる。
create table if not exists public.work_rules (
  id text primary key,
  title text not null,
  version_label text not null,
  effective_on date,
  body text not null,
  updated_at timestamptz not null default now()
);
alter table public.work_rules enable row level security;
revoke all on public.work_rules from anon, authenticated, public;
grant select on public.work_rules to authenticated;
grant all on public.work_rules to service_role;
drop policy if exists work_rules_staff_read on public.work_rules;
create policy work_rules_staff_read on public.work_rules
  for select to authenticated
  using (public.is_staff());
comment on table public.work_rules is '就業規則など社内規程の本文。ログインした職員（staff_profiles で有効）だけが読める。';
