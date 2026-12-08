-- 児発 → 放デイ（小学校入学）の切替で、個別支援計画の期を 3/31 で切り、4/1 から新しい期にする。
-- 放デイになってからは 4/1・10/1 の6か月ごとになる（4/1 から +6か月 で進むため）。
-- 既に放デイの子・入学がまだ先の児発の子は、今までどおり「次期開始 +6か月」。
-- RLS・既存の権限は変えない。児童の行はこのファイルでは変えない。

-- 生年月日（任意）。空のときは保護者アセスメント（leo_child_assess.data の birth）を使う。
alter table public.leo_children add column if not exists birth_date date;
comment on column public.leo_children.birth_date is '生年月日。児発→放デイ（小学校入学の4/1）の期の切り替えに使う';

-- 生年月日：leo_children.birth_date → 無ければアセスメントの birth（2020/08/04 や 2020-08-04）
create or replace function public.leo_child_birth(p_child text) returns date
language plpgsql stable security definer set search_path = public as $$
declare b date; s text;
begin
  select c.birth_date into b from leo_children c
   where replace(replace(c.name, '　', ''), ' ', '') = replace(replace(p_child, '　', ''), ' ', '') limit 1;
  if b is not null then return b; end if;
  select btrim(a.data->>'birth') into s from leo_child_assess a
   where replace(replace(a.name, '　', ''), ' ', '') = replace(replace(p_child, '　', ''), ' ', '') limit 1;
  s := translate(coalesce(s, ''), '０１２３４５６７８９／', '0123456789/');
  if s ~ '^\d{4}[/-]\d{1,2}[/-]\d{1,2}$' then
    begin return to_date(replace(s, '/', '-'), 'YYYY-MM-DD'); exception when others then return null; end;
  end if;
  return null;
end $$;

-- 小学校に入る日（4/1）。4/2〜翌4/1生まれが同じ学年：4/1までの生まれは 生年+6年、4/2以降は 生年+7年 の4/1
create or replace function public.leo_school_entry(p_child text) returns date
language sql stable security definer set search_path = public as $$
  select case when b is null then null
    else make_date(extract(year from b)::int + case when to_char(b, 'MMDD') <= '0401' then 6 else 7 end, 4, 1) end
  from (select public.leo_child_birth(p_child) b) x
$$;

-- 期の終わりの日：開始日から6か月（いつもどおり）。ただし児発の子で、その6か月の途中に入学の4/1が来るなら 3/31 で切る
create or replace function public.leo_plan_term_end(p_child text, p_start date) returns date
language plpgsql stable security definer set search_path = public as $$
declare e date; k text; normal date;
begin
  if p_start is null then return null; end if;
  normal := (p_start + interval '6 months' - interval '1 day')::date;
  select c.kind into k from leo_children c
   where replace(replace(c.name, '　', ''), ' ', '') = replace(replace(p_child, '　', ''), ' ', '') limit 1;
  if k is distinct from '児発' then return normal; end if;
  e := public.leo_school_entry(p_child);
  if e is not null and p_start < e and e <= normal then return e - 1; end if;
  return normal;
end $$;

revoke all on function public.leo_child_birth(text) from public, anon;
revoke all on function public.leo_school_entry(text) from public, anon;
revoke all on function public.leo_plan_term_end(text, date) from public, anon;
grant execute on function public.leo_child_birth(text) to authenticated;
grant execute on function public.leo_school_entry(text) to authenticated;
grant execute on function public.leo_plan_term_end(text, date) to authenticated;

-- 本案の同意で次期へ繰り越す（いま本番で動いている内容のまま、期の終わり・次期開始だけ leo_plan_term_end に）。フラグOFFの間は何もしない
create or replace function public.leo_track_roll() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if not coalesce((select enabled from leo_flags where name = 'plan_track_rollover'), false) then return new; end if;
  if old.next_start is null then return new; end if;
  new.term_no := old.term_no + 1;
  new.period_from := old.next_start;
  new.period_to := public.leo_plan_term_end(old.child, old.next_start);
  new.next_start := new.period_to + 1;
  new.survey_due := (new.next_start - interval '1 month' + interval '14 days')::date;
  new.survey_sent_at := null; new.survey_answered_at := null; new.staff_mon_at := null;
  new.genan_date := null; new.kaigi_date := null; new.honan_date := null;
  new.plan_made := false; new.genan_consent_at := null; new.honan_consent_at := null;
  new.note := btrim(coalesce(old.note, '') || ' ' || to_char(now() at time zone 'Asia/Tokyo', 'YYYY/MM/DD') || ' 自動更新'
    || case when new.next_start = public.leo_school_entry(old.child) and new.period_to <> (old.next_start + interval '6 months' - interval '1 day')::date
       then '（小学校入学のため3/31まで。4/1から放デイの期）' else '' end);
  return new;
end $$;
