-- 抜け一覧（検め帳）#nuke 用のビューと、土曜の職員別依頼（staff_todo）登録。
-- 会長承認 2026-12-12 8:54。秘書の土曜の抜け検知と、茶夢監督の火曜の署名点検を置き換える。
-- 見られるのは can_manage()（事務・管理者・児発管）と会長だけ。中身は gap_private（APIに出ない）に置き、public のビューで権限を確かめる。
create schema if not exists gap_private;
revoke all on schema gap_private from public;
revoke all on schema gap_private from anon, authenticated;


-- 署名を特定の職員が取る利用者（会長指示 2026-12-12）。行は SQL で入れる（利用者の名前はリポジトリに書かない）。
-- via は 'wednesday'（その職員への水曜の署名連絡で取る）など、取り方の区別。
create table if not exists gap_private.sign_assign (
  user_id bigint primary key,
  assignee uuid not null,
  via text not null default 'wednesday',
  note text,
  created_at timestamptz not null default now()
);
revoke all on gap_private.sign_assign from public, anon, authenticated;

-- 名前の空白を取って比べる
create or replace function gap_private.nm(t text) returns text language sql immutable as $$ select replace(replace(coalesce(t,''),' ',''),'　','') $$;

create or replace view gap_private.items as
with d as (select (now() at time zone 'Asia/Tokyo')::date as today),
chair as (select gap_private.nm(full_name) fn, gap_private.nm(nikki_name) nn from public.staff_profiles where is_chair and active),
-- 利用者1人について、直近90日に全職員分が未署名（署名済み0件・職員2人以上）→ 取り方の問題かもしれないので依頼にしない
kin_amb as (
  select v.user_id from public.kin_visit v, d where v.visit_date >= d.today - 90
  group by v.user_id having count(*) filter (where v.sign_status = '署名済み') = 0 and count(distinct v.staff_name) >= 2
),
kv as (
  select v.id, v.visit_date, v.user_id, v.staff_name, v.service, v.start_time, v.content, v.sign_status, v.autofill_at,
         u.name as user_name, u.contract_end,
         exists (select 1 from chair c where gap_private.nm(v.staff_name) <> '' and (gap_private.nm(v.staff_name) = c.fn or gap_private.nm(v.staff_name) = c.nn)) as is_chair,
         v.user_id in (select user_id from kin_amb) as ambiguous
  from public.kin_visit v left join public.kin_user u on u.id = v.user_id
  where u.contract_end is null or v.visit_date <= u.contract_end  -- サービス終了日より後は抜け一覧に出さない
),
cr as (
  select r.id, r.service_date, r.user_id, r.support_note, r.signature_data, r.signed_at, r.autofill_at, cu.name as user_name,
         (select j.staff_name from public.chamu_journal j where j.journal_date = r.service_date order by j.updated_at desc nulls last limit 1) as staff_name
  from public.chamu_service_records r left join public.chamu_users cu on cu.id = r.user_id
),
cp as (
  select distinct on (p.user_id) p.id, p.user_id, p.term_no, p.end_on, p.status, p.author, cu.name as user_name
  from public.chamu_plans p join public.chamu_users cu on cu.id = p.user_id
  where coalesce(cu.active, true)
  order by p.user_id, p.term_no desc, p.end_on desc nulls last
),
lt as (
  select distinct on (t.child) t.child, t.term_no, t.period_to, t.plan_made, t.survey_due
  from public.leo_plan_track t order by t.child, t.term_no desc, t.period_to desc nulls last
),
leo_left as (select name from public.leo_child_info where left_on is not null and left_on <= (select today from d))
-- 会長本人の分は、どの事業所でも記入者の名前で判定する（茶夢は業務日誌の記入者）
select x.office, x.kind, x.sub, x.label, x.rec_id, x.user_ref, x.user_name, x.item_date, x.staff_name,
       (x.is_chair or exists (select 1 from chair c where gap_private.nm(x.staff_name) <> '' and (gap_private.nm(x.staff_name) = c.fn or gap_private.nm(x.staff_name) = c.nn))) as is_chair,
       case when sa.user_id is not null then false else x.ambiguous end as ambiguous, x.link,
       (select today from d) - x.item_date as age_days, to_char(x.item_date, 'YYYY-MM') as bill_ym,
       (sa.user_id is not null) as assigned_sign,
       (select coalesce(nullif(p.nikki_name, ''), p.full_name) from public.staff_profiles p where p.user_id = sa.assignee) as assigned_to,
       sa.via as assigned_via
from (
  -- 金斗雲 未署名（自動補完の行は「要確認」に回す）
  select '金斗雲'::text office, 'unsigned'::text kind, 'sign'::text sub, '訪問記録の利用者署名がない'::text label,
         kv.id::text rec_id, kv.user_id::text user_ref, kv.user_name, kv.visit_date item_date, kv.staff_name, kv.is_chair, kv.ambiguous,
         '#kintoun/check'::text link
  from kv where kv.sign_status is distinct from '署名済み' and kv.autofill_at is null
  union all
  select '金斗雲', 'empty', 'content', '訪問記録のサービス内容が空欄', kv.id::text, kv.user_id::text, kv.user_name, kv.visit_date, kv.staff_name, kv.is_chair, false, '#kintoun/visit'
  from kv where coalesce(btrim(kv.content), '') = '' and kv.autofill_at is null
  union all
  select '金斗雲', 'autofill_review', 'autofill', '自動で写した記録（要確認）', kv.id::text, kv.user_id::text, kv.user_name, kv.visit_date, kv.staff_name, kv.is_chair, false, '#kintoun/visit'
  from kv where kv.autofill_at is not null and kv.content like '【自動補完%'
  union all
  -- 金斗雲 計画：期間が入っていないので期限は判定しない（推測で6か月とはしない）
  select '金斗雲', 'plan', 'period_blank', '計画の期間が空欄（期限が判定できない）', p.user_name || ':' || p.version, null, p.user_name, null::date, null, false, false, '#kintoun/consent'
  from (select distinct on (user_name) user_name, version, period from public.kin_plan order by user_name, version desc) p
  where coalesce(btrim(p.period), '') = ''
    and not exists (select 1 from public.kin_user eu where eu.name = p.user_name and eu.contract_end is not null
                      and eu.contract_end < (select today from d))  -- サービス終了した利用者は出さない
  union all
  -- 茶夢 未署名・空欄・自動補完（担当はその日の業務日誌の記入者）
  select '茶夢', 'unsigned', 'sign', '実績記録票の利用者署名がない', cr.id::text, cr.user_id::text, cr.user_name, cr.service_date, cr.staff_name, false, false, '#chamu/records'
  from cr where coalesce(cr.signature_data, '') = '' and cr.signed_at is null and cr.autofill_at is null
  union all
  select '茶夢', 'empty', 'content', '支援内容が空欄', cr.id::text, cr.user_id::text, cr.user_name, cr.service_date, cr.staff_name, false, false, '#chamu/records'
  from cr where coalesce(btrim(cr.support_note), '') = '' and cr.autofill_at is null
  union all
  select '茶夢', 'autofill_review', 'autofill', '自動で写した記録（要確認）', cr.id::text, cr.user_id::text, cr.user_name, cr.service_date, cr.staff_name, false, false, '#chamu/records'
  from cr where cr.autofill_at is not null and cr.support_note like '【自動補完%'
  union all
  -- 茶夢 計画：最新の期だけ。期限切れ／30日以内／本案まで済んでいない
  select '茶夢', 'plan',
         case when cp.end_on < (select today from d) then 'plan_expired' when cp.end_on <= (select today from d) + 30 then 'plan_due' else 'plan_not_final' end,
         case when cp.end_on < (select today from d) then '計画の期限切れ' when cp.end_on <= (select today from d) + 30 then '計画の期限が30日以内' else '計画が本案まで済んでいない（' || coalesce(cp.status, '状態なし') || '）' end,
         cp.id::text, cp.user_id::text, cp.user_name, cp.end_on, cp.author, false, false, '#chamu/plan'
  from cp where cp.end_on <= (select today from d) + 30 or coalesce(cp.status, '') <> '本案確定'
  union all
  -- レオ 計画：最新の期の終わりが30日以内（または過ぎた）で、次の計画が未作成。退所した子は除く
  select 'レオ', 'plan', case when lt.period_to < (select today from d) then 'plan_expired' else 'plan_due' end,
         case when lt.period_to < (select today from d) then '計画の期限切れ（次の計画が未作成）' else '計画の期限が30日以内（次の計画が未作成）' end,
         lt.child || ':' || lt.term_no, lt.child, lt.child, lt.period_to,
         (select p.author from public.leo_plans p where p.child = lt.child and p.term_no = lt.term_no order by p.id desc limit 1), false, false, '#leo/plan'
  from lt where not coalesce(lt.plan_made, false) and lt.period_to <= (select today from d) + 30 and lt.child not in (select name from leo_left)
  union all
  -- レオ 日誌（利用の行）の時間・活動の空欄、実績の状況の空欄（直近30日。秘書の点検と同じ幅）
  select 'レオ', 'empty', 'nikki', '日誌の時間・活動が空欄', n.day || ':' || n.row_no, n.child, n.child, n.day, null, false, false, '#leo/nikki'
  from public.leo_nikki n, d where n.kind = '利用' and n.day between d.today - 30 and d.today
    and (coalesce(n.start_time, '') = '' or coalesce(n.end_time, '') = '' or coalesce(n.activity, '') = '')
  union all
  select 'レオ', 'empty', 'jisseki', '実績の状況が空欄', j.day || ':' || j.child, j.child, j.child, j.day, null, false, false, '#leo/jisseki'
  from public.leo_jisseki j, d where j.day between d.today - 30 and d.today and coalesce(btrim(j.status), '') = ''
) x
left join gap_private.sign_assign sa on x.office = '金斗雲' and x.kind = 'unsigned' and sa.user_id::text = x.user_ref;
revoke all on gap_private.items from public, anon, authenticated;

-- 締めの帯：毎月10日が前月分の請求締め。今日が10日以前なら前月分が対象、11日以降なら今月分が対象（締めは翌月10日）
create or replace view gap_private.deadline as
with d as (select (now() at time zone 'Asia/Tokyo')::date as today)
select d.today,
  case when extract(day from d.today) <= 10 then to_char(d.today - interval '1 month', 'YYYY-MM') else to_char(d.today, 'YYYY-MM') end as target_ym,
  case when extract(day from d.today) <= 10 then (date_trunc('month', d.today) + interval '9 day')::date
       else (date_trunc('month', d.today) + interval '1 month 9 day')::date end as next_deadline,
  case when extract(day from d.today) <= 10 then to_char(d.today - interval '2 month', 'YYYY-MM') else to_char(d.today - interval '1 month', 'YYYY-MM') end as prev_ym
from d;
revoke all on gap_private.deadline from public, anon, authenticated;

-- 画面用（会長と can_manage() だけ行が見える）
drop view if exists public.v_gap_summary;
drop view if exists public.v_gap_items;
create or replace view public.v_gap_items as
select i.* from gap_private.items i where public.can_manage() or public.is_chair();

create or replace view public.v_gap_summary as
select i.office, i.kind, i.sub, i.label, i.staff_name, i.is_chair, i.ambiguous, i.assigned_sign, i.assigned_to, i.assigned_via,
       count(*)::int as n,
       min(i.item_date) as oldest, max(i.item_date) as newest,
       count(*) filter (where i.age_days > 5)::int as n_over5,
       count(*) filter (where i.age_days > 14)::int as n_over14,
       count(*) filter (where i.bill_ym = dl.target_ym)::int as n_target,
       count(*) filter (where i.bill_ym = dl.prev_ym)::int as n_prev,
       count(*) filter (where i.bill_ym < dl.target_ym)::int as n_overdue,
       dl.today, dl.target_ym, dl.prev_ym, dl.next_deadline, (dl.next_deadline - dl.today)::int as days_left
from gap_private.items i cross join gap_private.deadline dl
where public.can_manage() or public.is_chair()
group by i.office, i.kind, i.sub, i.label, i.staff_name, i.is_chair, i.ambiguous, i.assigned_sign, i.assigned_to, i.assigned_via, dl.today, dl.target_ym, dl.prev_ym, dl.next_deadline;

revoke all on public.v_gap_items, public.v_gap_summary from public, anon;
grant select on public.v_gap_items, public.v_gap_summary to authenticated;
