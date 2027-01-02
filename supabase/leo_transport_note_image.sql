-- レオ「利用者情報」の送迎のメモに、画像を1枚置けるようにする。
-- 画像の本体は非公開バケット leo-transport-notes に置く。表には置き場所（パス）だけを足す。
-- 既存の transport_note（メモ本文）は更新しない。ほかの事業所の表・バケットは触らない。
-- 読む：レオ職員・事務・請求担当（leo_child_info と同じ）／置く・消す：レオの児発管・管理者・事務（can_manage_for('レオ')）。
-- 公開バケットにはしない。公開URLでは読めない。
-- 適用：Supabase の SQL Editor にこのファイルを貼って Run（再実行できる）。
-- 画面を先に出しても、これを実行するまで画像欄は「SQL未実行」の案内になる。メモ本文の保存は今までどおり。

alter table public.leo_child_info
  add column if not exists transport_note_image text;

alter table public.leo_child_info drop constraint if exists leo_child_info_transport_note_image_check;
alter table public.leo_child_info
  add constraint leo_child_info_transport_note_image_check
  check (
    transport_note_image is null
    or transport_note_image ~ '^img/[0-9a-f]{16,64}\.(png|jpg|jpeg|webp)$'
  );

comment on column public.leo_child_info.transport_note_image is
  '送迎のメモに添える画像の置き場所。非公開バケット leo-transport-notes のパス。公開URLは入れない。メモ本文（transport_note）とは別。';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'leo-transport-notes',
  'leo-transport-notes',
  false,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists leo_tn_img_sel on storage.objects;
drop policy if exists leo_tn_img_ins on storage.objects;
drop policy if exists leo_tn_img_upd on storage.objects;
drop policy if exists leo_tn_img_del on storage.objects;

-- 見る：レオ所属の職員、事務（can_bill）、請求担当（can_seikyu）。金斗雲・茶夢の職員は対象外。
create policy leo_tn_img_sel on storage.objects for select to authenticated
  using (
    bucket_id = 'leo-transport-notes'
    and (
      public.my_office() = 'レオ'
      or public.can_bill()
      or public.can_seikyu()
    )
  );

create policy leo_tn_img_ins on storage.objects for insert to authenticated
  with check (
    bucket_id = 'leo-transport-notes'
    and public.can_manage_for('レオ')
    and name ~ '^img/[0-9a-f]{16,64}\.(png|jpg|jpeg|webp)$'
  );

create policy leo_tn_img_upd on storage.objects for update to authenticated
  using (
    bucket_id = 'leo-transport-notes'
    and public.can_manage_for('レオ')
  )
  with check (
    bucket_id = 'leo-transport-notes'
    and public.can_manage_for('レオ')
    and name ~ '^img/[0-9a-f]{16,64}\.(png|jpg|jpeg|webp)$'
  );

create policy leo_tn_img_del on storage.objects for delete to authenticated
  using (
    bucket_id = 'leo-transport-notes'
    and public.can_manage_for('レオ')
  );

notify pgrst, 'reload schema';
