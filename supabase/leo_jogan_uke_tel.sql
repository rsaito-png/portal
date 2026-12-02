-- 上限管理 受付所（2026-12-02 齊藤さん）：
-- 1) リンクを開くときの確かめを「事業所番号10桁」から「事業所の電話番号の下4桁」に変える。
--    電話番号（tel）が入っていない事業所は、これまでどおり事業所番号で確かめる。打ち間違い10回で止めるのは同じ。
--    電話番号は先方の画面へは返さない（確かめる前も後も）。
-- 2) 先方の画面に「備考（総合窓口）」を1か所。送った版ごとに残し、書いてあれば「私への依頼」の知らせに中身を入れる。
-- 3) 「番号が違う」ボタンは「当事業所の利用者ではありません」に言い換え（知らせの文言も）。
alter table public.leo_jg_office add column if not exists tel text check (tel is null or tel ~ '^[0-9-]{10,13}$');
alter table public.leo_jg_sub add column if not exists remarks text check (remarks is null or char_length(remarks) <= 1000);

-- 電話番号（ハイフンなし）の下4桁
create or replace function public.leo_jg_tel4(p_tel text) returns text
language sql immutable as $$ select right(regexp_replace(coalesce(p_tel, ''), '[^0-9]', '', 'g'), 4) $$;
revoke all on function public.leo_jg_tel4(text) from public, anon;

create or replace function public.leo_jg_check(p_token text, p_office_no text) returns public.leo_jg_link
language plpgsql security definer set search_path = public as $$
declare l public.leo_jg_link; o public.leo_jg_office; n text; ok boolean;
begin
  select * into l from public.leo_jg_link where token = coalesce(p_token, '');
  if not found or l.revoked_at is not null or now() > l.expires_at or l.fail_count >= 10 then return null; end if;
  select * into o from public.leo_jg_office where id = l.office_id;
  n := regexp_replace(translate(coalesce(p_office_no, ''), '０１２３４５６７８９', '0123456789'), '[^0-9]', '', 'g');
  if coalesce(o.tel, '') <> '' then
    ok := char_length(n) = 4 and n = public.leo_jg_tel4(o.tel);
  else
    ok := o.office_no is not null and (n = o.office_no or n = o.office_no_alt);
  end if;
  if not ok then
    update public.leo_jg_link set fail_count = fail_count + 1 where id = l.id;
    return null;
  end if;
  return l;
end $$;
revoke all on function public.leo_jg_check(text, text) from public, anon, authenticated;

-- 先方の最初の画面：何を聞くか（'tel'＝電話番号の下4桁／'no'＝事業所番号）だけを返す。使えないリンクは null。番号そのものは返さない
create or replace function public.leo_jg_gate(p_token text) returns text
language sql stable security definer set search_path = public as $$
  select case when coalesce(o.tel, '') <> '' then 'tel' else 'no' end
  from public.leo_jg_link l join public.leo_jg_office o on o.id = l.office_id
  where l.token = coalesce(p_token, '') and l.revoked_at is null and now() <= l.expires_at and l.fail_count < 10
$$;
revoke all on function public.leo_jg_gate(text) from public;
grant execute on function public.leo_jg_gate(text) to anon, authenticated;

-- 先方が送る（備考つき）。古い5引数の版は使わなくなるので外す（データは消えない）
drop function if exists public.leo_jg_submit(text, text, text, text, jsonb);
create or replace function public.leo_jg_submit(p_token text, p_office_no text, p_service_kind text, p_contact text, p_rows jsonb, p_remarks text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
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
  for oc in select * from public.leo_jg_office_child where office_id = o.id and active loop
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
revoke all on function public.leo_jg_submit(text, text, text, text, jsonb, text) from public;
grant execute on function public.leo_jg_submit(text, text, text, text, jsonb, text) to anon, authenticated;

-- 「当事業所の利用者ではありません」（もとの「番号が違う」）
create or replace function public.leo_jg_flag(p_token text, p_office_no text, p_key bigint, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l public.leo_jg_link; o public.leo_jg_office; oc public.leo_jg_office_child; fid bigint;
begin
  l := public.leo_jg_check(p_token, p_office_no);
  if l.id is null then return jsonb_build_object('ok', false, 'reason', 'link'); end if;
  select * into oc from public.leo_jg_office_child where id = p_key and office_id = l.office_id and active;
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
revoke all on function public.leo_jg_flag(text, text, bigint, text) from public;
grant execute on function public.leo_jg_flag(text, text, bigint, text) to anon, authenticated;

-- 開く（送った版に備考を足す。ほかは前と同じ。電話番号は返さない）
create or replace function public.leo_jg_open(p_token text, p_office_no text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l public.leo_jg_link; o public.leo_jg_office; rows jsonb; subs jsonb; res jsonb; flags jsonb; prev_ym text;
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
  from public.leo_jg_office_child oc where oc.office_id = o.id and oc.active;
  select coalesce(jsonb_agg(jsonb_build_object('version', s.version, 'at', s.submitted_at, 'service_kind', s.service_kind, 'contact', s.contact, 'remarks', s.remarks,
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('key', r.oc_id, 'total_yen', r.total_yen, 'num_wrong', r.num_wrong)), '[]'::jsonb) from public.leo_jg_sub_row r where r.sub_id = s.id)
    ) order by s.version), '[]'::jsonb) into subs
  from public.leo_jg_sub s where s.ym = l.ym and s.office_id = o.id;
  -- 結果：その事業所の児童の分だけ。行（lines）はほかの事業所の名前・金額も載る正式な結果票なので、
  -- 結果票そのもの（sheet）は事業所番号を確かめた先方にだけ渡す
  select coalesce(jsonb_agg(jsonb_build_object('key', oc.id, 'last4', right(coalesce(public.leo_jg_jno(oc, o.is_test), ''), 4), 'masked', public.leo_jg_mask(oc.child),
      'version', x.version, 'at', x.created_at, 'result_kind', x.result_kind,
      'after_yen', (select (ln->>'after')::int from jsonb_array_elements(x.lines) ln where ln->>'office_id' = o.id::text limit 1),
      -- 結果票も先方には伏字で渡す（2026-12-02 齊藤さん「結果票も伏字にして」）。決まった項目だけを詰め直し、氏名・番号の全桁は入れない
      'sheet', jsonb_build_object('ym', x.sheet->'ym', 'city_no', x.sheet->'city_no', 'cap', x.sheet->'cap', 'kind', x.sheet->'kind',
        'lines', x.sheet->'lines', 'sumTotal', x.sheet->'sumTotal', 'sumBurden', x.sheet->'sumBurden', 'sumAfter', x.sheet->'sumAfter',
        'made_on', x.sheet->'made_on', 'masked', true,
        'child', public.leo_jg_mask(coalesce(x.sheet->>'child', oc.child)),
        'guardian', public.leo_jg_mask(x.sheet->>'guardian'),
        'jukyusha_no', '…' || right(coalesce(public.leo_jg_jno(oc, o.is_test), x.sheet->>'jukyusha_no', ''), 4))) order by oc.sort_no, x.version), '[]'::jsonb) into res
  from public.leo_jg_office_child oc join public.leo_jg_result x on x.child = oc.child and x.ym = l.ym and x.is_test = o.is_test
  where oc.office_id = o.id and oc.active
    and exists (select 1 from jsonb_array_elements(x.lines) ln where ln->>'office_id' = o.id::text)
    -- 見込みの版と、見込みの版より前の版（作り直し待ち）は先方に出さない
    and not exists (select 1 from public.leo_jg_result y where y.ym = x.ym and y.child = x.child and y.is_test = x.is_test and y.version >= x.version and y.provisional);
  return jsonb_build_object('ok', true, 'ym', l.ym, 'office_name', o.name, 'office_no', o.office_no, 'service_kind', o.service_kind,
    'deadline', l.deadline, 'expires_at', l.expires_at, 'rows', rows, 'subs', subs, 'results', res, 'is_test', o.is_test,
    'contact_leo', 'rsaito@psr-seishinkai.org');
end $$;
revoke all on function public.leo_jg_open(text, text) from public;
grant execute on function public.leo_jg_open(text, text) to anon, authenticated;

-- 電話番号（公開情報で確かめたもの）。さくら四日市はあとで追記（末尾）
update public.leo_jg_office set tel = '059-328-4206' where office_no = '2450201161' and tel is null; -- ここから未来へ四日市校（公式サイト kokomira.biz）
update public.leo_jg_office set tel = '059-335-3630' where office_no = '2450201237' and tel is null; -- みんトモ（WAM NET 公表データ）
update public.leo_jg_office set tel = '059-325-4121' where office_no = '2450200049' and tel is null; -- あけぼの学園（四日市市サイト・WAM NET）
update public.leo_jg_office set tel = '059-358-9241' where office_no = '2450201252' and tel is null; -- ウィズ・ユー大矢知（公式サイト・WAM NET）
update public.leo_jg_office set tel = '059-340-6522' where office_no = '2450200304' and tel is null; -- わかば四日市いくわ（WAM NET 公表データ）
update public.leo_jg_office set tel = '059-000-1234' where office_no = '9999999901' and is_test and tel is null; -- 見本（架空）
-- 追記（2026-12-02 齊藤さん「さくらの電話番号ぐぐって調べなさい」）：さくら四日市（houkago-navi.com 四日市市一覧）
update public.leo_jg_office set tel = '090-6099-2637' where office_no = '2450200957' and tel is null;
