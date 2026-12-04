-- 2026年11月分の初期データ（上限管理の送信）。再実行できる。
-- 宛先メール（先方から届いたメール・書類を正とする）
update public.leo_jg_office set contact_email = 'sakurayokkaichi@gmail.com', contact_name = coalesce(contact_name, '今村') where id = 5 and office_no = '2450200957';
update public.leo_jg_office set contact_email = 'friends-all110@outlook.jp' where id = 3 and office_no = '2450201237';

-- 西山 琴：ひまわりキッズは 2026-03-31 で終了。他事業所はみんトモだけ
update public.leo_jg_kanri set other_offices = 'みんトモ（2450201237）',
  note = 'ひまわりキッズ（保育所等訪問支援）は2026-03-31で終了。'
 where child = '西山 琴';
update public.leo_jogan_master set partner_name = 'みんトモ', partner_email = 'friends-all110@outlook.jp' where child = '西山 琴';
-- 宛名と担当者（12/2 に送ったメールと同じ）
update public.leo_jg_kanri set kanri_office_name = 'あいプロジェクト', contact_name = '江頭' where child = '谷口 惺太朗';
update public.leo_jg_kanri set contact_name = '小澤' where child = '市川 碧音';
update public.leo_jg_kanri set contact_name = '今村' where child = '平山 悠翔';

-- みんトモの11月分（12/3 メールで受領）を受付所に代理入力として入れる（Webhook は partner だけなので鳴らない）
do $$
declare v int; sid bigint;
begin
  if not exists (select 1 from public.leo_jg_sub s join public.leo_jg_sub_row r on r.sub_id = s.id
                 where s.ym = '2026-11' and s.office_id = 3 and r.oc_id = 6) then
    select coalesce(max(version), 0) + 1 into v from public.leo_jg_sub where ym = '2026-11' and office_id = 3;
    insert into public.leo_jg_sub (link_id, ym, office_id, version, service_kind, contact, source, received_note)
    values (null, '2026-11', 3, v, '放課後等デイサービス', 'レオが代理入力（メール受領）', 'leo_proxy_mail', '12/3 18:08 メールで受領（一覧表の画像）。総費用47,749・負担4,600')
    returning id into sid;
    insert into public.leo_jg_sub_row (sub_id, oc_id, child, total_yen) values (sid, 6, '西山 琴', 47749);
  end if;
end $$;

-- 西山 琴の結果票（結果3。レオ30,852→3,085、みんトモ47,749→1,515。齊藤さん確認済み）
insert into public.leo_jg_result (ym, child, version, result_kind, cap, leo_total, leo_source, lines, sheet, is_test, provisional, note)
select '2026-11', '西山 琴', 1, 3, 4600, 30852, 'auto',
  '[{"no":1,"name":"レオ","after":3085,"total":30852,"burden":3085,"ichiwari":3085,"office_id":"leo","office_no":"2450201047"},
    {"no":2,"name":"みんトモ","after":1515,"total":47749,"burden":4600,"ichiwari":4774,"office_id":"3","office_no":"2450201237"}]'::jsonb,
  jsonb_build_object('ym', '2026-11', 'city_no', '242024', 'jukyusha_no', '0000022715', 'guardian', '西山茂雄', 'child', '西山 琴',
    'cap', 4600, 'kind', 3, 'sumTotal', 78601, 'sumBurden', 7685, 'sumAfter', 4600, 'made_on', '2026-12-04',
    'lines', '[{"no":1,"name":"レオ","after":3085,"total":30852,"burden":3085,"ichiwari":3085,"office_id":"leo","office_no":"2450201047"},
               {"no":2,"name":"みんトモ","after":1515,"total":47749,"burden":4600,"ichiwari":4774,"office_id":"3","office_no":"2450201237"}]'::jsonb),
  false, false, null
where not exists (select 1 from public.leo_jg_result where ym = '2026-11' and child = '西山 琴' and not is_test);

insert into public.leo_jg_kanri_month (ym, child, result_kind, status, note) values
  ('2026-11', '西山 琴', 3, '結果票作成済（送信待ち）', 'みんトモ分は12/3受領。レオ3,085円・みんトモ1,515円。')
on conflict (ym, child) do update set result_kind = 3, status = excluded.status, note = excluded.note;
update public.leo_jg_kanri_month set leo_burden = 1273, received_at = coalesce(received_at, '2026-12-04 08:40+09')
 where ym = '2026-11' and child = '平山 悠翔';
update public.leo_jg_kanri_month set status = '一覧表送信済（12/2）・結果票は先方待ち'
 where ym = '2026-11' and child in ('市川 碧音', '谷口 惺太朗');

-- 12/2 16:01（日本時間）に rsaito@ から送った一覧表（パターンB）を送信済みとして履歴に入れる
insert into public.leo_jg_send (ym, child, doc_kind, doc_version, office_id, office_name, office_no, to_email, subject, body, filename,
  status, source, gmail_id, queued_by_name, queued_at, sent_at, note)
select * from (values
  ('2026-11', '市川 碧音', 'ichiran', 1, 4::bigint, 'あけぼの学園', '2450200022', 'akebonogakuen@city.yokkaichi.mie.jp',
   'R8.11月　市〇碧〇様　利用者負担額一覧表', '（齊藤さんが Gmail から送信）', 'IC_あけぼの宛_R8.11利用者負担額一覧表.pdf',
   'sent', 'manual_record', '1a2358f37a294d7a', '齊藤連', '2026-12-02 07:01:47+00'::timestamptz, '2026-12-02 07:01:47+00'::timestamptz, '12/2 rsaito@ から送信（ポータル導入前）'),
  ('2026-11', '平山 悠翔', 'ichiran', 1, 5::bigint, 'さくら四日市', '2450200957', 'sakurayokkaichi@gmail.com',
   'R8.11月　平〇悠〇様利用者負担額一覧表', '（齊藤さんが Gmail から送信）', 'HY_さくら宛_R8.11利用者負担額一覧表.pdf',
   'sent', 'manual_record', '1a2358f3d531c2e9', '齊藤連', '2026-12-02 07:01:49+00'::timestamptz, '2026-12-02 07:01:49+00'::timestamptz, '12/2 rsaito@ から送信（ポータル導入前）'),
  ('2026-11', '谷口 惺太朗', 'ichiran', 1, null::bigint, 'あいプロジェクト', '2450200171', 'i-project@sf.commufa.jp',
   'R8.11月　谷〇惺〇朗様利用者負担額一覧表', '（齊藤さんが Gmail から送信）', 'TK_あいぷろ宛_R8.11利用者負担額一覧表.pdf',
   'sent', 'manual_record', '1a2358f448dc3d68', '齊藤連', '2026-12-02 07:01:51+00'::timestamptz, '2026-12-02 07:01:51+00'::timestamptz, '12/2 rsaito@ から送信（ポータル導入前）')
) as v(ym, child, doc_kind, doc_version, office_id, office_name, office_no, to_email, subject, body, filename, status, source, gmail_id, queued_by_name, queued_at, sent_at, note)
where not exists (select 1 from public.leo_jg_send s where s.ym = v.ym and s.child = v.child and s.doc_kind = v.doc_kind and s.source = 'manual_record');

-- 西山の一覧の宛先（終了したひまわりキッズ）をみんトモへ
update leo_jg_kanri set partner_email='friends-all110@outlook.jp' where child='西山 琴' and partner_email like 'himawari%';
