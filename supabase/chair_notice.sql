-- 会長ページ「📌 お知らせ」欄（会長承認 2026-12-12 9:01）。表示は開いたときに SQL で数えるだけ（決まった時刻の確認処理はなし）。
-- chair_notices()        … 会長ページが呼ぶ。is_chair() だけ。法定研修・委員会 と レオ職員の休み をまとめて返す（何もないグループは返さない）。
-- leo_staff_off_notice() … レオ職員の休み（読み取りだけ・is_chair()）。明日、17時以降は明後日も。
-- leo_off_notice_send()  … pg_cron 毎日 17:00 JST（日〜金）。明日休みの人がいる日だけ、Webhook（pg_net）で秘書のルーチンへ1回送る。
--   Webhook の URL と秘密は private_config にだけ置く（リポジトリには書かない）：leo_off_notice_webhook_url / leo_off_notice_webhook_secret。
--   どちらかが空なら送らない。
-- 研修の対象外は ht_notice_exclude（職員ID）。ht_staff など既存のデータは変えない。
create extension if not exists pg_net;

create table if not exists public.ht_notice_exclude (
  staff_id text primary key,
  reason text,
  created_at timestamptz not null default now()
);
alter table public.ht_notice_exclude enable row level security;
revoke all on public.ht_notice_exclude from anon, authenticated;
grant all on public.ht_notice_exclude to service_role;
-- 会長決定 2026-12-12：金彌・谷口は研修の対象外、河合は退職
insert into public.ht_notice_exclude (staff_id, reason) values
  ('S0007', '研修の対象外（会長 12/12）'),
  ('S0011', '研修の対象外（会長 12/12）'),
  ('S0013', '退職（会長 12/12）')
on conflict (staff_id) do nothing;

create or replace function public.chair_md(d date) returns text language sql immutable set search_path = public as $$
  select to_char(d, 'FMMM/FMDD') || '（' || (array['日','月','火','水','木','金','土'])[extract(dow from d)::int + 1] || '）' $$;
create or replace function public.chair_md0(d date) returns text language sql immutable set search_path = public as $$
  select to_char(d, 'FMMM/FMDD') $$;
create or replace function public.ht_committee_short(p_id text, p_name text) returns text language sql immutable set search_path = public as $$
  select case p_id when 'C01' then '虐待防止' when 'C02' then '身体拘束' when 'C03' then '感染症対策' when 'C04' then 'BCP見直し' when 'C05' then '安全計画見直し' else p_name end $$;

-- 休みの人（1日分）。シフト職員（いつもの型がある人）の kind='休み'、note が「シフトなし」でないもの。休所の日は空。祝日でも「休み」が入っていれば出す。
create or replace function public.leo_off_for(p_day date) returns table(name text, note text)
language sql stable security definer set search_path = public as $$
  select replace(public.staff_shift_name(d.user_id), '　', ' ') as name, nullif(btrim(d.note), '') as note
  from public.staff_shift_day d
  join public.staff_profiles p on p.user_id = d.user_id and p.active
  where d.day = p_day and d.kind = '休み' and coalesce(btrim(d.note), '') <> 'シフトなし'
    and exists (select 1 from public.staff_shift_base b where b.user_id = d.user_id)
    and not exists (select 1 from public.leo_events e where e.day = p_day and e.kind = '休所')
  order by p.full_name $$;

-- 画面用の中身。p_now は試験用（既定は今）。明日、日本時間の17時以降は明後日も。
create or replace function public.leo_staff_off_items(p_now timestamptz default now()) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_j timestamp := p_now at time zone 'Asia/Tokyo'; v_today date := v_j::date; d date; k int; res jsonb := '[]'::jsonb; names text[]; notes text[]; ls jsonb;
begin
  for k in 1..case when extract(hour from v_j) >= 17 then 2 else 1 end loop
    d := v_today + k;
    select coalesce(array_agg(o.name), '{}'), coalesce(array_agg(coalesce(o.note, '')), '{}') into names, notes from public.leo_off_for(d) o;
    if array_length(names, 1) is null then continue; end if;
    select coalesce(jsonb_agg(names[i] || '：' || notes[i]), '[]'::jsonb) into ls from generate_subscripts(names, 1) i where notes[i] <> '';
    res := res || jsonb_build_array(jsonb_build_object(
      'day', d, 'tag', case when k = 1 then '明日' else '明後日' end, 'tone', 'info',
      'title', public.chair_md(d) || 'レオ職員の休み：' || array_to_string(names, '・'), 'lines', ls, 'names', to_jsonb(names), 'notes', to_jsonb(notes)));
  end loop;
  return res;
end $$;

create or replace function public.leo_staff_off_notice() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(public.is_chair(), false) then return '[]'::jsonb; end if;
  return public.leo_staff_off_items();
end $$;

-- 法定研修・委員会（法定研修ボットの毎週の声かけと同じ見方）。p_today は試験用。
create or replace function public.chair_ht_notice(p_today date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_today date := coalesce(p_today, (now() at time zone 'Asia/Tokyo')::date);
  v_fy int := case when extract(month from v_today) >= 4 then extract(year from v_today)::int else extract(year from v_today)::int - 1 end;
  items jsonb := '[]'::jsonb; fold jsonb := '[]'::jsonb;
  g record; t record; e record; dr record;
  v_names text; v_l1 text; v_soon text; v_past text; v_blank text; v_tag text; v_tone text; v_lines jsonb; v_note text; v_rec text; v_days int;
begin
  -- 1. 委員会：予定日（なければ予定月）が2週間以内か過ぎていて、その月に確定した開催記録がないもの
  for g in
    with pl as (
      select distinct on (u.cid) u.cid, p.planned_on,
             coalesce(p.planned_on, (make_date(p.fy + (p.month < 4)::int, p.month, 1) + interval '1 month - 1 day')::date) as due
      from public.ht_committee_plan p cross join lateral unnest(p.committee_ids) as u(cid)
      where p.fy = v_fy
        and coalesce(p.planned_on, make_date(p.fy + (p.month < 4)::int, p.month, 1)) <= v_today + 14
        and not exists (select 1 from public.ht_committee_logs l where l.committee_id = u.cid and l.status = '確定'
             and (l.held_at at time zone 'Asia/Tokyo')::date between make_date(p.fy + (p.month < 4)::int, p.month, 1)
                 and (make_date(p.fy + (p.month < 4)::int, p.month, 1) + interval '1 month - 1 day')::date)
      order by u.cid, due)
    select planned_on, due, array_agg(cid order by cid) as cids from pl group by planned_on, due order by due
  loop
    select string_agg(public.ht_committee_short(c.id, c.name), '・' order by c.id) into v_names from public.ht_committees c where c.id = any(g.cids);
    -- 同じ予定日の議事録の下書き（本番の下書きを見本より先に）
    select l.held_at, l.attendees, (l.id like 'SAMPLE-%') as is_sample into dr
      from public.ht_committee_logs l
     where l.committee_id = any(g.cids) and l.status = '下書き' and g.planned_on is not null
       and (l.held_at at time zone 'Asia/Tokyo')::date = g.planned_on
     order by (l.id like 'SAMPLE-%'), l.created_at desc limit 1;
    if g.planned_on is null then
      v_l1 := v_names || 'の委員会の開催日が、まだ決まっていません。';
      v_tag := '日を決める'; v_tone := 'red';
    elsif g.planned_on < v_today then
      v_l1 := v_names || 'の委員会は、予定の ' || public.chair_md(g.planned_on) || case when dr.held_at is not null then to_char(dr.held_at at time zone 'Asia/Tokyo', 'HH24:MI') else '' end
              || 'を過ぎていますが、' || case when dr.held_at is null then '' when dr.is_sample then '議事録は見本の下書きだけで、' else '議事録は下書きのままで、' end || '確定した開催記録がありません。';
      v_tag := '要確認'; v_tone := 'red';
    else
      v_l1 := v_names || 'の委員会は ' || public.chair_md(g.planned_on) || ' に予定されています。' || case when dr.held_at is not null then '議事録の下書きはあります。' else '議事録の下書きはまだありません。' end;
      v_tag := 'あと' || (g.planned_on - v_today) || '日'; v_tone := 'amber';
    end if;
    -- 期限（ht_committees.next_due）：近いもの／すでに過ぎたもの
    select string_agg(x.s, '、' order by x.nd) into v_soon from (
      select c.next_due as nd, string_agg(public.ht_committee_short(c.id, c.name), '・' order by c.id) || ' ' || public.chair_md0(c.next_due) || '（あと' || (c.next_due - v_today) || '日）' as s
        from public.ht_committees c where c.id = any(g.cids) and c.next_due >= v_today group by c.next_due) x;
    select string_agg(x.s, '、' order by x.nd) into v_past from (
      select c.next_due as nd, string_agg(public.ht_committee_short(c.id, c.name), '・' order by c.id) || ' ' || public.chair_md0(c.next_due) as s
        from public.ht_committees c where c.id = any(g.cids) and c.next_due < v_today group by c.next_due) x;
    v_lines := jsonb_build_array(v_l1);
    if v_soon is not null then v_lines := v_lines || jsonb_build_array('期限が近いもの：' || v_soon || '。'); end if;
    if v_past is not null then v_lines := v_lines || jsonb_build_array('すでに過ぎた期限：' || v_past || '。'); end if;
    -- 下書きの空欄（＿＿ が残っている行）
    v_blank := null;
    if dr.attendees is not null and dr.attendees like '%＿%' then
      select string_agg(trim(both '：: 　' from regexp_replace(regexp_replace(ln, '[（(][^）)]*[）)]', '', 'g'), '＿+', '', 'g')), '、') into v_blank
        from unnest(string_to_array(dr.attendees, E'\n')) as ln where ln like '%＿%';
      if v_blank is not null then v_lines := v_lines || jsonb_build_array('下書きでまだ空欄：' || v_blank || '。'); end if;
    end if;
    items := items || jsonb_build_array(jsonb_build_object(
      'tag', v_tag, 'tone', v_tone, 'title', case when array_length(g.cids, 1) > 1 then '合同委員会' else coalesce(v_names, '委員会') end ||
        case when g.planned_on is not null and g.planned_on < v_today then 'を開いたか確認' when g.planned_on is null then '：開催日を決める' else 'の開催' end,
      'lines', v_lines, 'link', jsonb_build_object('href', '#ht/comm', 'label', '委員会タブを開く')));
  end loop;

  -- 2. 研修：職員×研修で、期限が過ぎた（または2週間以内の）回の受講が足りない人。対象外（ht_notice_exclude）は数えない
  for t in
    with dues as (
      select tr.id as tid, tr.name as tname, (make_date(v_fy + (m < 4)::int, m, 1) + interval '1 month - 1 day')::date as due
      from public.ht_trainings tr cross join lateral unnest(tr.months) as u(m) where tr.active),
    rounds as (
      select distinct d.tid, d.tname, s.id as sid, s.name as sname, s.hired, d.due
      from dues d
      join public.ht_trainings tr on tr.id = d.tid
      join public.ht_offices_t o on (tr.target_types && array['全事業'] or tr.target_types && o.types) and (o.start_date is null or o.start_date <= d.due)
      join public.ht_staff s on s.status = '在籍' and (s.main_office = o.id or o.id = any(s.sub_offices))
      where d.due <= v_today + 14 and not exists (select 1 from public.ht_notice_exclude x where x.staff_id = s.id)),
    agg as (
      select r.tid, r.tname, r.sid, r.sname, r.hired, count(*) as n_all,
             (select count(*) from public.ht_records h where h.staff_id = r.sid and h.training_id = r.tid and h.fy = v_fy and h.passed in ('合格', '参加')) as done
      from rounds r group by r.tid, r.tname, r.sid, r.sname, r.hired),
    pend as (
      select a.*, (select r2.due from rounds r2 where r2.tid = a.tid and r2.sid = a.sid order by r2.due offset a.done limit 1) as due_show,
             exists (select 1 from public.staff_todo td where td.source_key = 'ht:' || a.tid || ':' || a.sid) as has_req
      from agg a where a.n_all > a.done)
    select p.tid, p.tname, min(p.due_show) as first_due, count(*)::int as n,
           exists (select 1 from public.staff_todo td where td.source_key like 'ht:' || p.tid || ':%') as announced,
           coalesce(jsonb_agg(p.sname order by p.sid) filter (where p.has_req), '[]'::jsonb) as open_names,
           coalesce(jsonb_agg(p.sname || case when p.hired >= v_today - 90 then '（' || public.chair_md0(p.hired) || '入社）' else '' end order by p.sid) filter (where not p.has_req), '[]'::jsonb) as noreq_names
    from pend p group by p.tid, p.tname order by min(p.due_show), p.tid
  loop
    if t.announced then
      select string_agg(x.s, '・' order by x.d) into v_rec from (
        select s.name || case when count(*) over () = 1 then 'さんは ' else ' ' end || public.chair_md0((r.taken_at at time zone 'Asia/Tokyo')::date) as s, r.taken_at as d
        from public.ht_records r join public.ht_staff s on s.id = r.staff_id
        where r.training_id = t.tid and r.fy = v_fy and r.passed in ('合格', '参加') and r.taken_at >= (v_today - 14)::timestamptz
          and not exists (select 1 from public.ht_notice_exclude x where x.staff_id = s.id)) x;
      v_days := v_today - t.first_due;
      v_note := case when v_rec is null then null when position('さんは' in v_rec) > 0 then v_rec || ' に合格しました。' else '最近の合格：' || v_rec end;
      items := items || jsonb_build_array(jsonb_build_object(
        'tag', case when v_days > 0 then v_days || '日超過' else 'あと' || (-v_days) || '日' end, 'tone', case when v_days > 0 then 'red' else 'amber' end,
        'title', t.tname || '（期限 ' || public.chair_md0(t.first_due) || '）',
        'names', jsonb_build_object('label', '案内済みで、まだの人', 'list', t.open_names),
        'note', v_note,
        'chk', case when jsonb_array_length(t.noreq_names) > 0 then jsonb_build_object('stamp', '案内がまだ', 'label', '案内の依頼がまだ出ていない未受講', 'list', t.noreq_names) else null end,
        'link', null));
    else
      fold := fold || jsonb_build_array(t.tname || '（期限 ' || public.chair_md0(t.first_due) || '）：' || t.n || '人がまだ');
    end if;
  end loop;

  -- 3. 訓練・点検・見直し（そのほかの期限）：事業所ごとに、期限の回の実施記録が足りないもの
  for e in
    with er as (
      select ev.id as eid, ev.name as ename, o.id as oid, o.name as oname, o.sort as osort, d.due
      from public.ht_events ev cross join lateral unnest(ev.months) as u(m)
      cross join lateral (select (make_date(v_fy + (m < 4)::int, m, 1) + interval '1 month - 1 day')::date as due) d
      join public.ht_offices_t o on (ev.target_types && array['全事業'] or ev.target_types && o.types) and (o.start_date is null or o.start_date <= d.due)
      where ev.active and d.due <= v_today + 14),
    ea as (
      select r.eid, r.ename, r.oid, r.oname, r.osort, count(*) as n_all,
             (select count(*) from public.ht_event_logs l where l.event_id = r.eid and l.office_id = r.oid and l.done_on >= make_date(v_fy, 4, 1) and l.done_on < make_date(v_fy + 1, 4, 1)) as done
      from er r group by r.eid, r.ename, r.oid, r.oname, r.osort),
    ep as (
      select a.*, (select r2.due from er r2 where r2.eid = a.eid and r2.oid = a.oid order by r2.due offset a.done limit 1) as due_show from ea a where a.n_all > a.done)
    select eid, ename, min(due_show) as first_due, string_agg(oname, '・' order by osort) as offs from ep group by eid, ename order by min(due_show), eid
  loop
    fold := fold || jsonb_build_array(e.ename || '（期限 ' || public.chair_md0(e.first_due) || '）：' || e.offs);
  end loop;

  if jsonb_array_length(items) = 0 and jsonb_array_length(fold) = 0 then return null; end if;
  return jsonb_build_object('key', 'ht', 'title', '法定研修・委員会', 'icon', '📚', 'tone', 'red', 'items', items,
    'fold', case when jsonb_array_length(fold) > 0 then jsonb_build_object('title', 'そのほかの期限（研修・訓練・点検・見直し）', 'lines', fold) else null end);
end $$;

-- 会長ページが呼ぶ入り口。会長だけ。何もないグループは返さない。
create or replace function public.chair_notices() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare ht jsonb; leo jsonb; res jsonb := '[]'::jsonb; chat boolean;
begin
  if not coalesce(public.is_chair(), false) then return '[]'::jsonb; end if;
  ht := public.chair_ht_notice();
  if ht is not null then res := res || jsonb_build_array(ht); end if;
  leo := public.leo_staff_off_items();
  if jsonb_array_length(leo) > 0 then
    select (count(*) = 2) into chat from public.private_config where k in ('leo_off_notice_webhook_url', 'leo_off_notice_webhook_secret') and coalesce(trim(v), '') <> '';
    res := res || jsonb_build_array(jsonb_build_object('key', 'leo_off', 'title', 'レオ職員の休み', 'icon', '🌙', 'tone', 'info', 'items', leo,
      'chat_note', case when chat then '休みの前日17時に、チャットでもお知らせします。' else null end));
  end if;
  return res;
end $$;

-- 毎日17:00 JST（日〜金）。明日（日本時間）休みの人がいる日だけ、秘書のルーチンの Webhook を1回呼ぶ。送った＝1、送らない・送れない＝0
create or replace function public.leo_off_notice_send() returns int
language plpgsql security definer set search_path = public, extensions as $$
declare v_day date := (now() at time zone 'Asia/Tokyo')::date + 1; names text[]; notes text[]; u text; s text; rid bigint;
begin
  select array_agg(o.name order by o.name), array_agg(coalesce(o.note, '') order by o.name) into names, notes from public.leo_off_for(v_day) o;
  if names is null then return 0; end if;
  select v into u from public.private_config where k = 'leo_off_notice_webhook_url';
  select v into s from public.private_config where k = 'leo_off_notice_webhook_secret';
  if coalesce(trim(u), '') = '' or coalesce(trim(s), '') = '' then return 0; end if;
  begin
    select net.http_post(url := u,
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || s),
      body := jsonb_build_object('date', v_day::text, 'label', public.chair_md(v_day), 'names', to_jsonb(names), 'notes', to_jsonb(notes)),
      timeout_milliseconds := 10000) into rid;
  exception when others then return 0; end;
  return 1;
end $$;

revoke all on function public.chair_md(date), public.chair_md0(date), public.ht_committee_short(text, text), public.leo_off_for(date),
  public.leo_staff_off_items(timestamptz), public.chair_ht_notice(date), public.leo_off_notice_send() from public, anon, authenticated;
revoke all on function public.chair_notices(), public.leo_staff_off_notice() from public, anon;
grant execute on function public.chair_notices(), public.leo_staff_off_notice() to authenticated;

-- 毎日 17:00 JST = 08:00 UTC、日〜金（土曜17時は翌日が日曜なので送らない）
select cron.schedule('leo-off-notice-1700', '0 8 * * 0-5', $c$select public.leo_off_notice_send()$c$);
