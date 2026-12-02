-- 上限管理 受付所：メールで一覧表をくれた事業所の分を、レオが代理入力する（2026-12-02 齊藤さん「データを取り込んで結果を送るのはアリ」）
-- 代理入力はリンクなし（link_id 空）・source='leo_proxy_mail'。版は先方の入力と同じ通し番号で積み、上書きしない。
alter table public.leo_jg_sub alter column link_id drop not null;
alter table public.leo_jg_sub add column if not exists source text not null default 'partner';
alter table public.leo_jg_sub add column if not exists received_note text;
alter table public.leo_jg_sub add column if not exists entered_by uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'leo_jg_sub_source_chk') then
    alter table public.leo_jg_sub add constraint leo_jg_sub_source_chk check (source in ('partner', 'leo_proxy_mail'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'leo_jg_sub_link_chk') then
    alter table public.leo_jg_sub add constraint leo_jg_sub_link_chk check (link_id is not null or source = 'leo_proxy_mail');
  end if;
end $$;

-- p_rows: [{"oc_id": 5, "total_yen": 60999}, ...]。職員だけ。通知（staff_todo）は作らない
create or replace function public.leo_jg_proxy_submit(p_ym text, p_office_id bigint, p_service_kind text, p_rows jsonb, p_note text)
returns int language plpgsql security definer set search_path = public as $$
declare v int; sid bigint; r jsonb; oc public.leo_jg_office_child;
begin
  if not public.leo_jg_staff() then raise exception '会長・事務・レオの管理者のみ'; end if;
  if p_ym !~ '^\d{4}-\d{2}$' then raise exception '月の形が違います'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception '金額がありません'; end if;
  perform pg_advisory_xact_lock(hashtext('leo_jg_sub:' || p_ym || ':' || p_office_id));
  select coalesce(max(version), 0) + 1 into v from public.leo_jg_sub where ym = p_ym and office_id = p_office_id;
  insert into public.leo_jg_sub (link_id, ym, office_id, version, service_kind, contact, source, received_note, entered_by)
  values (null, p_ym, p_office_id, v, coalesce(nullif(p_service_kind, ''), '放課後等デイサービス'), 'レオが代理入力（メール受領）', 'leo_proxy_mail', left(p_note, 300), auth.uid())
  returning id into sid;
  for r in select * from jsonb_array_elements(p_rows) loop
    select * into oc from public.leo_jg_office_child where id = (r->>'oc_id')::bigint and office_id = p_office_id and active;
    if oc.id is null then raise exception 'この事業所の児童ではありません'; end if;
    insert into public.leo_jg_sub_row (sub_id, oc_id, child, total_yen) values (sid, oc.id, oc.child, (r->>'total_yen')::int);
  end loop;
  return v;
end $$;
revoke all on function public.leo_jg_proxy_submit(text, bigint, text, jsonb, text) from public, anon;
grant execute on function public.leo_jg_proxy_submit(text, bigint, text, jsonb, text) to authenticated;
