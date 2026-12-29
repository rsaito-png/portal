-- レオ上限管理のポータル完結化（2026-12-29 齊藤さん承認）
-- A: 請求担当（can_seikyu）に leo_jippi / leo_jippi_day の読み書きを開く
-- C: 事業所×児童（leo_jg_office_child）に有効月（from_ym / to_ym）を持たせ、関係関数を月対応にする
-- 1: 反映ボタンの記録用RPC（bot・Webhook を呼ばず「完了」行だけ残す）

-- ===== A. 実費請求のRLSに請求担当を追加 =====
drop policy if exists jippi_seikyu on public.leo_jippi;
create policy jippi_seikyu on public.leo_jippi
  for all to authenticated
  using (public.can_seikyu())
  with check (public.can_seikyu());

drop policy if exists jippi_day_seikyu on public.leo_jippi_day;
create policy jippi_day_seikyu on public.leo_jippi_day
  for all to authenticated
  using (public.can_seikyu())
  with check (public.can_seikyu());

-- ===== C. 事業所×児童の有効月（from_ym / to_ym） =====
alter table public.leo_jg_office_child add column if not exists from_ym text;
alter table public.leo_jg_office_child add column if not exists to_ym text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'leo_jg_oc_ym_fmt' and conrelid = 'public.leo_jg_office_child'::regclass
  ) then
    alter table public.leo_jg_office_child
      add constraint leo_jg_oc_ym_fmt
      check (
        (from_ym is null or from_ym ~ '^\d{4}-(0[1-9]|1[0-2])$')
        and (to_ym is null or to_ym ~ '^\d{4}-(0[1-9]|1[0-2])$')
        and (from_ym is null or to_ym is null or from_ym <= to_ym)
      );
  end if;
end $$;

create or replace function public.leo_jg_oc_active_in(p_oc public.leo_jg_office_child, p_ym text)
returns boolean
language sql
immutable
as $$
  select p_oc.active
    and (p_oc.from_ym is null or p_oc.from_ym <= p_ym)
    and (p_oc.to_ym is null or p_oc.to_ym >= p_ym)
$$;

create or replace function public.leo_jg_open(p_token text, p_office_no text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare l public.leo_jg_link; o public.leo_jg_office; rows jsonb; subs jsonb; res jsonb; prev_ym text;
begin
  l := public.leo_jg_check(p_token, p_office_no);
  if l.id is null then return jsonb_build_object('ok', false); end if;
  update public.leo_jg_link set opened_at = coalesce(opened_at, now()), fail_count = 0 where id = l.id;
  select * into o from public.leo_jg_office where id = l.office_id;
  prev_ym := to_char((l.ym || '-01')::date - interval '1 month', 'YYYY-MM');
  select coalesce(jsonb_agg(jsonb_build_object(
      'key', oc.id,
      'last4', right(coalesce(public.leo_jg_jno(oc, o.is_test), ''), 4),
      'masked', public.leo_jg_mask(oc.child),
      'prev_total', (select r.total_yen from public.leo_jg_sub s join public.leo_jg_sub_row r on r.sub_id = s.id
                      where s.office_id = o.id and s.ym = prev_ym and r.oc_id = oc.id order by s.version desc limit 1),
      'flag_open', exists (select 1 from public.leo_jg_numflag f where f.oc_id = oc.id and f.ym = l.ym and f.resolved_at is null)
    ) order by oc.sort_no, oc.id), '[]'::jsonb) into rows
  from public.leo_jg_office_child oc
  where oc.office_id = o.id and public.leo_jg_oc_active_in(oc, l.ym);
  select coalesce(jsonb_agg(jsonb_build_object('version', s.version, 'at', s.submitted_at, 'service_kind', s.service_kind, 'contact', s.contact, 'remarks', s.remarks,
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('key', r.oc_id, 'total_yen', r.total_yen, 'num_wrong', r.num_wrong)), '[]'::jsonb) from public.leo_jg_sub_row r where r.sub_id = s.id)
    ) order by s.version), '[]'::jsonb) into subs
  from public.leo_jg_sub s where s.ym = l.ym and s.office_id = o.id;
  select coalesce(jsonb_agg(jsonb_build_object('key', oc.id, 'last4', right(coalesce(public.leo_jg_jno(oc, o.is_test), ''), 4), 'masked', public.leo_jg_mask(oc.child),
      'version', x.version, 'at', x.created_at, 'result_kind', x.result_kind,
      'after_yen', (select (ln->>'after')::int from jsonb_array_elements(x.lines) ln where ln->>'office_id' = o.id::text limit 1),
      'sheet', jsonb_build_object('ym', x.sheet->'ym', 'city_no', x.sheet->'city_no', 'cap', x.sheet->'cap', 'kind', x.sheet->'kind',
        'lines', x.sheet->'lines', 'sumTotal', x.sheet->'sumTotal', 'sumBurden', x.sheet->'sumBurden', 'sumAfter', x.sheet->'sumAfter',
        'made_on', x.sheet->'made_on', 'masked', true,
        'child', public.leo_jg_mask(coalesce(x.sheet->>'child', oc.child)),
        'guardian', public.leo_jg_mask(x.sheet->>'guardian'),
        'jukyusha_no', '…' || right(coalesce(public.leo_jg_jno(oc, o.is_test), x.sheet->>'jukyusha_no', ''), 4))) order by oc.sort_no, x.version), '[]'::jsonb) into res
  from public.leo_jg_office_child oc join public.leo_jg_result x on x.child = oc.child and x.ym = l.ym and x.is_test = o.is_test
  where oc.office_id = o.id and public.leo_jg_oc_active_in(oc, l.ym)
    and exists (select 1 from jsonb_array_elements(x.lines) ln where ln->>'office_id' = o.id::text)
    and not exists (select 1 from public.leo_jg_result y where y.ym = x.ym and y.child = x.child and y.is_test = x.is_test and y.version >= x.version and y.provisional);
  return jsonb_build_object('ok', true, 'ym', l.ym, 'office_name', o.name, 'office_no', o.office_no, 'service_kind', o.service_kind,
    'deadline', l.deadline, 'expires_at', l.expires_at, 'rows', rows, 'subs', subs, 'results', res, 'is_test', o.is_test,
    'contact_leo', 'rsaito@psr-seishinkai.org');
end $$;

create or replace function public.leo_jg_submit(p_token text, p_office_no text, p_service_kind text, p_contact text, p_rows jsonb, p_remarks text default null::text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare l public.leo_jg_link; o public.leo_jg_office; v int; sid bigint; r jsonb; oc public.leo_jg_office_child; t int; n int := 0; rm text;
begin
  l := public.leo_jg_check(p_token, p_office_no);
  if l.id is null then return jsonb_build_object('ok', false, 'reason', 'link'); end if;
  if coalesce(trim(p_contact), '') = '' then return jsonb_build_object('ok', false, 'reason', 'contact'); end if;
  if coalesce(trim(p_service_kind), '') = '' or char_length(p_service_kind) > 50 then return jsonb_build_object('ok', false, 'reason', 'kind'); end if;
  if jsonb_typeof(p_rows) <> 'array' then return jsonb_build_object('ok', false, 'reason', 'rows'); end if;
  rm := nullif(left(trim(coalesce(p_remarks, '')), 1000), '');
  select * into o from public.leo_jg_office where id = l.office_id;
  perform pg_advisory_xact_lock(hashtext('leo_jg_sub:' || l.ym || ':' || o.id));
  select coalesce(max(version), 0) + 1 into v from public.leo_jg_sub where ym = l.ym and office_id = o.id;
  insert into public.leo_jg_sub (link_id, ym, office_id, version, service_kind, contact, remarks)
  values (l.id, l.ym, o.id, v, trim(p_service_kind), left(trim(p_contact), 300), rm) returning id into sid;
  for oc in select * from public.leo_jg_office_child where office_id = o.id and public.leo_jg_oc_active_in(leo_jg_office_child, l.ym) loop
    select x into r from jsonb_array_elements(p_rows) x where x->>'key' = oc.id::text limit 1;
    t := null;
    if r is not null and coalesce(r->>'total_yen', '') ~ '^\d{1,8}$' then t := (r->>'total_yen')::int; end if;
    insert into public.leo_jg_sub_row (sub_id, oc_id, child, total_yen, num_wrong)
    values (sid, oc.id, oc.child, t, exists (select 1 from public.leo_jg_numflag f where f.oc_id = oc.id and f.ym = l.ym and f.resolved_at is null));
    if t is not null then n := n + 1; end if;
  end loop;
  perform public.leo_jg_todo('jgu:sub:' || l.ym || ':' || o.id || ':' || v,
    case when o.is_test then '【テスト】' else '' end || '上限管理：' || o.name || 'から' || split_part(l.ym, '-', 2)::int || '月分の総費用額が届きました（第' || v || '版・' || n || '人）'
    || case when rm is not null then '／備考：' || rm else '' end);
  return jsonb_build_object('ok', true, 'version', v, 'filled', n);
end $$;

create or replace function public.leo_jg_flag(p_token text, p_office_no text, p_key bigint, p_note text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare l public.leo_jg_link; o public.leo_jg_office; oc public.leo_jg_office_child; fid bigint;
begin
  l := public.leo_jg_check(p_token, p_office_no);
  if l.id is null then return jsonb_build_object('ok', false, 'reason', 'link'); end if;
  select * into oc from public.leo_jg_office_child
  where id = p_key and office_id = l.office_id and public.leo_jg_oc_active_in(leo_jg_office_child, l.ym);
  if not found then return jsonb_build_object('ok', false, 'reason', 'row'); end if;
  select * into o from public.leo_jg_office where id = l.office_id;
  select id into fid from public.leo_jg_numflag where oc_id = oc.id and ym = l.ym and resolved_at is null limit 1;
  if fid is null then
    insert into public.leo_jg_numflag (ym, office_id, oc_id, child, note, link_id)
    values (l.ym, o.id, oc.id, oc.child, nullif(left(trim(coalesce(p_note, '')), 300), ''), l.id) returning id into fid;
    perform public.leo_jg_todo('jgu:flag:' || fid,
      case when o.is_test then '【テスト】' else '' end || '上限管理：' || o.name || 'から「当事業所の利用者ではありません」（' || split_part(l.ym, '-', 2)::int || '月分・下4桁 '
      || right(coalesce(public.leo_jg_jno(oc, o.is_test), ''), 4) || '）'
      || case when nullif(trim(coalesce(p_note, '')), '') is not null then '／' || left(trim(p_note), 150) else '' end
      || '。確かめるまでこの行は計算に使いません');
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.leo_jg_issue(p_ym text, p_office_ids bigint[] default null::bigint[], p_deadline date default null::date, p_expires date default null::date)
returns integer
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare o record; n int := 0; d date; e date; base date;
begin
  if not public.leo_jg_staff() then raise exception '会長・事務・レオの管理者のみ'; end if;
  if p_ym !~ '^\d{4}-\d{2}$' then raise exception '月の形が違います'; end if;
  base := (p_ym || '-01')::date;
  d := coalesce(p_deadline, (base + interval '1 month' + interval '2 days')::date);
  e := coalesce(p_expires, (base + interval '2 month' - interval '1 day')::date);
  if e < d then raise exception '期限は締切より後にしてください'; end if;
  for o in select f.* from public.leo_jg_office f
           where f.active and f.office_no is not null
             and (p_office_ids is null or f.id = any (p_office_ids))
             and (p_office_ids is not null or not f.is_test)
             and exists (select 1 from public.leo_jg_office_child c where c.office_id = f.id and public.leo_jg_oc_active_in(c, p_ym)) loop
    update public.leo_jg_link set revoked_at = now() where ym = p_ym and office_id = o.id and revoked_at is null;
    insert into public.leo_jg_link (ym, office_id, token, deadline, expires_at)
    values (p_ym, o.id, encode(gen_random_bytes(24), 'hex') || encode(gen_random_bytes(8), 'hex'), d,
            ((e + 1)::timestamp at time zone 'Asia/Tokyo'));
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.leo_jg_proxy_submit(p_ym text, p_office_id bigint, p_service_kind text, p_rows jsonb, p_note text)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare v int; sid bigint; r jsonb; oc public.leo_jg_office_child;
begin
  if not public.leo_jg_staff() then raise exception '会長・事務・レオの管理者・請求担当のみ'; end if;
  if p_ym !~ '^\d{4}-\d{2}$' then raise exception '月の形が違います'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception '金額がありません'; end if;
  perform pg_advisory_xact_lock(hashtext('leo_jg_sub:' || p_ym || ':' || p_office_id));
  select coalesce(max(version), 0) + 1 into v from public.leo_jg_sub where ym = p_ym and office_id = p_office_id;
  insert into public.leo_jg_sub (link_id, ym, office_id, version, service_kind, contact, source, received_note, entered_by)
  values (null, p_ym, p_office_id, v, coalesce(nullif(p_service_kind, ''), '放課後等デイサービス'), 'レオが代理入力（メール受領）', 'leo_proxy_mail', left(p_note, 300), auth.uid())
  returning id into sid;
  for r in select * from jsonb_array_elements(p_rows) loop
    select * into oc from public.leo_jg_office_child
    where id = (r->>'oc_id')::bigint and office_id = p_office_id and public.leo_jg_oc_active_in(leo_jg_office_child, p_ym);
    if oc.id is null then raise exception 'この月にこの事業所の対象になっている児童ではありません'; end if;
    insert into public.leo_jg_sub_row (sub_id, oc_id, child, total_yen) values (sid, oc.id, oc.child, (r->>'total_yen')::int);
  end loop;
  return v;
end $$;

-- ===== 1. 反映ボタンの記録用RPC（Webhook・botを呼ばずに完了行だけ残す） =====
create or replace function public.leo_jippi_intake_record(p_ym text, p_result jsonb, p_is_test boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare r public.leo_jippi_intake_req; v_name text;
begin
  if not public.leo_jg_staff() then raise exception '会長・レオの管理者・請求担当のみ'; end if;
  if p_ym is null or p_ym !~ '^\d{4}-\d{2}$' then raise exception '月の形が違います'; end if;
  if p_result is null or jsonb_typeof(p_result) <> 'object' or length(p_result::text) > 20000 then
    raise exception '結果の形が違います';
  end if;
  select coalesce(full_name, nikki_name) into v_name from public.staff_profiles where user_id = auth.uid();
  insert into public.leo_jippi_intake_req (
    ym, is_test, status, requested_by_name, kicked,
    started_at, finished_at, result_text, screen_claimed_at, screen_result
  ) values (
    p_ym, coalesce(p_is_test, false), '完了', v_name, false,
    now(), now(), 'ポータルのデータだけで反映しました（メールは読んでいません）。', now(), p_result
  ) returning * into r;
  return jsonb_build_object(
    'id', r.id, 'ym', r.ym, 'status', r.status, 'kicked', r.kicked,
    'created_at', r.created_at, 'finished_at', r.finished_at,
    'screen_claimed_at', r.screen_claimed_at, 'screen_result', r.screen_result
  );
end $$;

revoke all on function public.leo_jippi_intake_record(text, jsonb, boolean) from public, anon;
grant execute on function public.leo_jippi_intake_record(text, jsonb, boolean) to authenticated;
