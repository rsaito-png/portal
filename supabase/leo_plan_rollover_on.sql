-- 2026-12-08 ゆか先生OK：本案の同意で管理表（leo_plan_track）を次の期へ自動で進める。
-- 期間は、同意が入った計画書（leo_plans の 現在の期+1）の開始日・終了日を正とする。
-- ただし児発の子で入学の4/1をまたぐときは 3/31 で切る（leo_plan_term_end。計画書の終了日のほうが遅くても3/31）。
-- 計画書がないときは今までどおり 次期開始 +6か月。

create or replace function public.leo_track_roll() returns trigger language plpgsql as $$
declare p record; calc date;
begin
  new.updated_at := now();
  if not coalesce((select enabled from leo_flags where name = 'plan_track_rollover'), false) then return new; end if;
  if old.next_start is null then return new; end if;
  select x.start_on, x.end_on into p from leo_plans x
   where replace(replace(x.child, '　', ''), ' ', '') = replace(replace(old.child, '　', ''), ' ', '') and x.term_no = old.term_no + 1
   limit 1;
  new.term_no := old.term_no + 1;
  new.period_from := coalesce(p.start_on, old.next_start);
  calc := public.leo_plan_term_end(old.child, new.period_from);
  new.period_to := least(coalesce(p.end_on, calc), calc);
  new.next_start := new.period_to + 1;
  new.survey_due := (new.next_start - interval '1 month' + interval '14 days')::date;
  new.survey_sent_at := null; new.survey_answered_at := null; new.staff_mon_at := null;
  new.genan_date := null; new.kaigi_date := null; new.honan_date := null;
  new.plan_made := false; new.genan_consent_at := null; new.honan_consent_at := null;
  new.note := btrim(coalesce(old.note, '') || ' ' || to_char(now() at time zone 'Asia/Tokyo', 'YYYY/MM/DD') || ' 自動更新'
    || case when new.next_start = public.leo_school_entry(old.child) and new.period_to < coalesce(p.end_on, (new.period_from + interval '6 months' - interval '1 day')::date)
       then '（小学校入学のため3/31まで。4/1から放デイの期）' else '' end);
  return new;
end $$;

-- 自動で進める設定をオンにする（データ：leo_flags の1行）
update public.leo_flags set enabled = true, updated_at = now(),
  note = '本案の同意で次期へ繰り越す。2026/12/08 ゆか先生OKでオン（GAS rollForward_ は使わない）'
 where name = 'plan_track_rollover';
