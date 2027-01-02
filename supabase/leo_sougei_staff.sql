-- レオ「送迎用職員の顔写真」。中村友香担当の画面用。
-- 名前と並びは public.leo_sougei_staff。写真の本体は非公開バケット leo-sougei-staff。
-- 表には置き場所（パス）だけを入れる。公開バケットにはしない。公開URLでは読めない。
-- ほかの事業所の表・バケットは触らない。職員マスタは変えない。
-- 見て直せる人：会長、レオの児発管・管理者・事務（can_manage_for('レオ')）、中村友香本人。
-- 現場のほかのレオ職員、金斗雲、茶夢は対象外。
-- 適用：このファイルはまだ実行しない。管理者があとで Supabase の SQL Editor に貼って Run する（再実行できる）。
-- 画面を先に出しても、これを実行するまで保存はできない。最初の4人の名前は画面側でも出す。
-- 写真の初期入れ：SQLのあと、写真ファイルを非公開バケットへ置く（公開リポジトリには写真を置かない）。

create table if not exists public.leo_sougei_staff (
  id bigint generated always as identity primary key,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  sort_order int not null default 0,
  photo_path text,
  updated_at timestamptz not null default now()
);

alter table public.leo_sougei_staff drop constraint if exists leo_sougei_staff_photo_path_check;
alter table public.leo_sougei_staff
  add constraint leo_sougei_staff_photo_path_check
  check (
    photo_path is null
    or photo_path ~ '^img/[0-9a-f]{16,64}\.(png|jpg|jpeg|webp)$'
  );

create index if not exists leo_sougei_staff_sort_idx on public.leo_sougei_staff (sort_order, id);

comment on table public.leo_sougei_staff is
  'レオの送迎用職員の顔写真。名前と並び。写真本体は非公開バケット leo-sougei-staff。';
comment on column public.leo_sougei_staff.photo_path is
  '非公開バケット leo-sougei-staff のパス。公開URLは入れない。';

alter table public.leo_sougei_staff enable row level security;
alter table public.leo_sougei_staff force row level security;

create or replace function public.leo_sougei_staff_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    public.is_chair()
    or public.can_manage_for('レオ')
    or exists (
      select 1 from public.staff_profiles
      where user_id = auth.uid()
        and replace(replace(coalesce(full_name, nikki_name, ''), ' ', ''), '　', '') = '中村友香'
    ),
    false
  )
$$;
revoke all on function public.leo_sougei_staff_ok() from public, anon;
grant execute on function public.leo_sougei_staff_ok() to authenticated;

drop policy if exists lss_sel on public.leo_sougei_staff;
drop policy if exists lss_ins on public.leo_sougei_staff;
drop policy if exists lss_upd on public.leo_sougei_staff;
drop policy if exists lss_del on public.leo_sougei_staff;
create policy lss_sel on public.leo_sougei_staff for select to authenticated
  using (public.leo_sougei_staff_ok());
create policy lss_ins on public.leo_sougei_staff for insert to authenticated
  with check (public.leo_sougei_staff_ok());
create policy lss_upd on public.leo_sougei_staff for update to authenticated
  using (public.leo_sougei_staff_ok())
  with check (public.leo_sougei_staff_ok());
create policy lss_del on public.leo_sougei_staff for delete to authenticated
  using (public.leo_sougei_staff_ok());

revoke all on public.leo_sougei_staff from anon, authenticated, public;
grant select, insert, update, delete on public.leo_sougei_staff to authenticated;
grant usage, select on sequence public.leo_sougei_staff_id_seq to authenticated;

create table if not exists public.leo_sougei_staff_meta (
  id int primary key default 1 check (id = 1),
  subtitle text not null default '山下　透和くんの送迎（毎週金曜日）'
    check (char_length(btrim(subtitle)) between 1 and 80),
  updated_at timestamptz not null default now()
);
alter table public.leo_sougei_staff_meta enable row level security;
alter table public.leo_sougei_staff_meta force row level security;
drop policy if exists lssm_sel on public.leo_sougei_staff_meta;
drop policy if exists lssm_ins on public.leo_sougei_staff_meta;
drop policy if exists lssm_upd on public.leo_sougei_staff_meta;
create policy lssm_sel on public.leo_sougei_staff_meta for select to authenticated
  using (public.leo_sougei_staff_ok());
create policy lssm_ins on public.leo_sougei_staff_meta for insert to authenticated
  with check (public.leo_sougei_staff_ok());
create policy lssm_upd on public.leo_sougei_staff_meta for update to authenticated
  using (public.leo_sougei_staff_ok())
  with check (public.leo_sougei_staff_ok());
revoke all on public.leo_sougei_staff_meta from anon, authenticated, public;
grant select, insert, update on public.leo_sougei_staff_meta to authenticated;
insert into public.leo_sougei_staff_meta (id, subtitle)
values (1, '山下　透和くんの送迎（毎週金曜日）')
on conflict (id) do nothing;

insert into public.leo_sougei_staff (name, sort_order)
select v.name, v.sort_order
from (values
  ('齊藤　連', 10),
  ('中村　友香', 20),
  ('中村　文', 30),
  ('下村　恵子', 40)
) as v(name, sort_order)
where not exists (
  select 1 from public.leo_sougei_staff s
  where replace(replace(s.name, ' ', ''), '　', '') = replace(replace(v.name, ' ', ''), '　', '')
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'leo-sougei-staff',
  'leo-sougei-staff',
  false,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists leo_ssp_img_sel on storage.objects;
drop policy if exists leo_ssp_img_ins on storage.objects;
drop policy if exists leo_ssp_img_upd on storage.objects;
drop policy if exists leo_ssp_img_del on storage.objects;

create policy leo_ssp_img_sel on storage.objects for select to authenticated
  using (
    bucket_id = 'leo-sougei-staff'
    and public.leo_sougei_staff_ok()
  );

create policy leo_ssp_img_ins on storage.objects for insert to authenticated
  with check (
    bucket_id = 'leo-sougei-staff'
    and public.leo_sougei_staff_ok()
    and name ~ '^img/[0-9a-f]{16,64}\.(png|jpg|jpeg|webp)$'
  );

create policy leo_ssp_img_upd on storage.objects for update to authenticated
  using (
    bucket_id = 'leo-sougei-staff'
    and public.leo_sougei_staff_ok()
  )
  with check (
    bucket_id = 'leo-sougei-staff'
    and public.leo_sougei_staff_ok()
    and name ~ '^img/[0-9a-f]{16,64}\.(png|jpg|jpeg|webp)$'
  );

create policy leo_ssp_img_del on storage.objects for delete to authenticated
  using (
    bucket_id = 'leo-sougei-staff'
    and public.leo_sougei_staff_ok()
  );

notify pgrst, 'reload schema';
