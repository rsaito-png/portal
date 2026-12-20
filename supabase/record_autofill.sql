-- 金斗雲・茶夢の「土曜の記録埋め」を Bot から SQL に置き換える（2026-12-12 会長承認）。
-- 決まり（不正請求と見られないための厳守事項）
--   1. 利用の根拠がある枠だけ。茶夢は日誌で「出席」の行がある日だけ（行は新しく作らない）。
--      金斗雲は、行がある枠に加え、予定（kin_supply／追加の kin_plan_day）があるのに行がない枠にも新しい行を作る（2026-12-12 会長決定。金斗雲監督と同じ）。
--      ただし kin_plan_day の「休み」と kin_autofill_hold の期間は作らない。
--   2. 写すのは支援内容の文だけ（金斗雲 content／茶夢 support_note）。署名・署名日時・サ責確認・職員確認・特記・報告①〜⑤・時刻・送迎・食事は写さない。
--   3. 空欄だけを埋める。手で書かれた記録は上書きしない。署名済み・職員確認済みの記録には触らない。
--   4. 埋めた記録は本文の先頭に【自動補完…要確認】の印、autofill_at／autofill_src の列にも記録する。写し元は手書きの記録だけ（自動補完の写しの写しはしない）。
--   5. 2回動いても二重にならない（空欄でなくなった記録は対象外。依頼は source_key で1人1件）。
--   6. 埋められない分（写し元がない・署名済みで空欄）は、担当者別依頼（staff_todo）にまとめる。山川美恵子さんには依頼しない。
-- 試しモード（p_apply=false、既定）は何も書かず、何をどこへ埋めるかの一覧を返す。

alter table public.kin_visit add column if not exists autofill_at timestamptz;
alter table public.kin_visit add column if not exists autofill_src text;
alter table public.chamu_journal_line add column if not exists autofill_at timestamptz;
alter table public.chamu_journal_line add column if not exists autofill_src text;
alter table public.chamu_service_records add column if not exists autofill_at timestamptz;
alter table public.chamu_service_records add column if not exists autofill_src text;
comment on column public.kin_visit.autofill_at is '記録埋め（record_autofill）が前回記録を写した日時。職員が確認・修正したら本文の印を外す。';
comment on column public.chamu_journal_line.autofill_at is '記録埋め（record_autofill）が前回記録を写した日時。';
comment on column public.chamu_service_records.autofill_at is '記録埋め（record_autofill）が前回記録を写した日時。';

-- 自動で記録を作らない期間（入院・休みなど、予定はあるが訪問していない期間）。会長・事務が入れる。
create table if not exists public.kin_autofill_hold (
  id bigserial primary key,
  user_id bigint not null references public.kin_user(id) on delete cascade,
  from_date date not null,
  to_date date not null,
  reason text,
  created_at timestamptz not null default now(),
  check (to_date >= from_date)
);
alter table public.kin_autofill_hold enable row level security;
revoke all on public.kin_autofill_hold from anon, public;
comment on table public.kin_autofill_hold is '金斗雲の記録埋め（record_autofill）が、予定だけの枠に記録を作らない期間。';

-- 二重防止：職員が同じ枠に新しい記録を保存したら、自動で作った未確認の行へその内容を入れ、新しい行は作らない。
-- 自動で作った行がすでに署名済み・確認済みなら触らず、職員の行をそのまま入れる。
create or replace function public.kin_visit_absorb_autofill() returns trigger
language plpgsql security definer set search_path = public as $$
declare a record;
begin
  if new.autofill_at is not null then return new; end if;  -- 記録埋め自身が作る行
  select v.id into a from public.kin_visit v
  where v.user_id = new.user_id and v.visit_date = new.visit_date
    and abs(extract(epoch from v.start_time - new.start_time)) <= 3600
    and v.autofill_at is not null and v.content like '【自動補完%'
    and v.sign_status is distinct from '署名済み' and v.signed_at is null
    and v.signature_url is null and v.signature_png is null
    and not coalesce(v.staff_confirmed, false) and not coalesce(v.sab_confirmed, false)
  order by abs(extract(epoch from v.start_time - new.start_time)) limit 1
  for update;
  if a.id is null then return new; end if;
  update public.kin_visit v set
    staff_name = new.staff_name, service = new.service, start_time = new.start_time, end_time = new.end_time,
    content = new.content, note = new.note,
    report1 = new.report1, report2 = new.report2, report3 = new.report3, report4 = new.report4, report5 = new.report5,
    instruction_id = coalesce(new.instruction_id, v.instruction_id),
    sign_status = new.sign_status, signed_at = new.signed_at, signer_kind = new.signer_kind,
    signature_url = new.signature_url, signature_png = new.signature_png, pdf_url = new.pdf_url,
    staff_confirmed = new.staff_confirmed, sab_confirmed = new.sab_confirmed,
    addition = new.addition, sign_reason = new.sign_reason, late_signed = coalesce(new.late_signed, v.late_signed),
    recorded_at = new.recorded_at, staff_confirmed_at = new.staff_confirmed_at,
    source_file = new.source_file, source_row = new.source_row,
    updated_by = new.updated_by, updated_at = coalesce(new.updated_at, now()),
    autofill_at = null
  where v.id = a.id;
  return null;
end $$;
drop trigger if exists kin_visit_absorb_autofill on public.kin_visit;
create trigger kin_visit_absorb_autofill before insert on public.kin_visit
  for each row execute function public.kin_visit_absorb_autofill();

create or replace function public.record_autofill_staff_uid(p_name text) returns uuid
language sql stable security definer set search_path = public as $$
  select p.user_id from public.staff_profiles p
  where p.active and coalesce(btrim(p_name), '') <> ''
    and (replace(replace(p.full_name, ' ', ''), '　', '') = replace(replace(p_name, ' ', ''), '　', '')
      or replace(replace(p.nikki_name, ' ', ''), '　', '') = replace(replace(p_name, ' ', ''), '　', ''))
  order by p.user_id limit 1
$$;

create or replace function public.record_autofill(p_office text, p_from date, p_to date, p_apply boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  items jsonb := '[]'::jsonb;
  todo jsonb := '[]'::jsonb;
  r record;
  s record;
  stamp text := to_char((now() at time zone 'Asia/Tokyo')::date, 'YYYY-MM-DD');
  mark text;
  n_fill int := 0; n_new int := 0; n_todo int := 0; n_todo_staff int := 0;
  who uuid;
begin
  if p_office not in ('金斗雲', '茶夢') then raise exception 'office は 金斗雲 か 茶夢'; end if;
  -- 同時に2回動いても二重に作らない
  if p_apply then perform pg_advisory_xact_lock(hashtext('record_autofill:' || p_office)); end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then raise exception '期間が正しくありません（62日以内）'; end if;

  if p_office = '金斗雲' then
    -- (a) 行があって「具体的な提供内容」が空の訪問記録
    for r in
      select v.* from public.kin_visit v
      where v.visit_date between p_from and p_to and coalesce(btrim(v.content), '') = ''
        and not exists (select 1 from public.kin_user eu where eu.id = v.user_id and eu.contract_end is not null and v.visit_date > eu.contract_end)  -- サービス終了日より後は対象外
      order by v.visit_date, v.start_time
    loop
      if r.sign_status = '署名済み' or r.signature_url is not null or r.signature_png is not null or r.signed_at is not null
         or coalesce(r.staff_confirmed, false) or coalesce(r.sab_confirmed, false) then
        todo := todo || jsonb_build_object('kind', 'blank-signed', 'id', r.id, 'user_id', r.user_id, 'date', r.visit_date, 'time', left(r.start_time::text, 5), 'staff', r.staff_name);
        continue;
      end if;
      select v.id, v.visit_date, v.content into s from public.kin_visit v
      where v.user_id = r.user_id and v.visit_date < r.visit_date
        and extract(dow from v.visit_date) = extract(dow from r.visit_date)
        and abs(extract(epoch from v.start_time - r.start_time)) <= 3600
        and coalesce(btrim(v.content), '') <> '' and v.autofill_at is null and v.content not like '【自動補完%'
      order by v.visit_date desc, v.start_time desc limit 1;
      if s.id is null then
        todo := todo || jsonb_build_object('kind', 'no-source', 'id', r.id, 'user_id', r.user_id, 'date', r.visit_date, 'time', left(r.start_time::text, 5), 'staff', r.staff_name);
        continue;
      end if;
      items := items || jsonb_build_object('table', 'kin_visit', 'id', r.id, 'user_id', r.user_id, 'date', r.visit_date, 'time', left(r.start_time::text, 5), 'src_id', s.id, 'src_date', s.visit_date);
      if p_apply then
        mark := '【自動補完：前回記録（' || to_char(s.visit_date, 'FMMM/FMDD') || '）の写し・要確認 ' || stamp || '】' || chr(10);
        update public.kin_visit set content = mark || s.content, autofill_at = now(), autofill_src = 'kin_visit:' || s.id
        where id = r.id and coalesce(btrim(content), '') = '' and sign_status is distinct from '署名済み' and signed_at is null;
      end if;
      n_fill := n_fill + 1;
    end loop;

    -- (b) 予定（週の予定 kin_supply・追加の予定 kin_plan_day）があるのに記録の行がない枠。
    --     2026-12-12 会長決定：金斗雲監督のルーチンと同じく、新しい記録の行を作って前回記録の本文を写す。
    --     写し元がなければ作らず依頼に回す。同じ人・同じ日・近い時刻（±60分）に記録があれば作らない。
    --     作らない期間（入院など）は kin_autofill_hold に入れる。
    for r in
      with d as (select generate_series(p_from, p_to, interval '1 day')::date d),
      slots as (
        select sp.user_id, sp.service, d.d, sp.start_time, sp.end_time from public.kin_supply sp join d on extract(dow from d.d) = sp.weekday
        where sp.weekday is not null and sp.start_time is not null and sp.end_time is not null
          and (sp.plan_from is null or d.d >= sp.plan_from) and (sp.plan_to is null or d.d <= sp.plan_to)
          and not exists (select 1 from public.kin_plan_day x where x.user_id = sp.user_id and x.service = sp.service and x.plan_date = d.d and x.kind = '休み')
        union
        select x.user_id, x.service, x.plan_date, x.start_time, x.end_time from public.kin_plan_day x
        where x.kind = '追加' and x.start_time is not null and x.end_time is not null and x.plan_date between p_from and p_to
      )
      select sl.*
      from slots sl join public.kin_user u on u.id = sl.user_id
      where (u.contract_start is null or sl.d >= u.contract_start)
        and (u.contract_end is null or sl.d <= u.contract_end)  -- サービス終了日より後の枠は作らない
        and not exists (select 1 from public.kin_visit v where v.user_id = sl.user_id and v.visit_date = sl.d
                          and abs(extract(epoch from v.start_time - sl.start_time)) <= 3600)
      order by sl.d, sl.start_time
    loop
      if exists (select 1 from public.kin_autofill_hold h where h.user_id = r.user_id and r.d between h.from_date and h.to_date) then
        continue;
      end if;
      select v.id, v.visit_date, v.content, v.staff_name into s from public.kin_visit v
      where v.user_id = r.user_id and v.visit_date < r.d
        and extract(dow from v.visit_date) = extract(dow from r.d)
        and abs(extract(epoch from v.start_time - r.start_time)) <= 3600
        and coalesce(btrim(v.content), '') <> '' and v.autofill_at is null and v.content not like '【自動補完%'
      order by v.visit_date desc, v.start_time desc limit 1;
      if s.id is null or coalesce(btrim(s.staff_name), '') = '' then
        todo := todo || jsonb_build_object('kind', 'no-source', 'user_id', r.user_id, 'date', r.d, 'time', left(r.start_time::text, 5),
                  'staff', (select v.staff_name from public.kin_visit v where v.user_id = r.user_id
                              and extract(dow from v.visit_date) = extract(dow from r.d)
                              and abs(extract(epoch from v.start_time - r.start_time)) <= 3600 and v.staff_name is not null
                            order by v.visit_date desc limit 1));
        continue;
      end if;
      items := items || jsonb_build_object('table', 'kin_visit', 'action', 'insert', 'user_id', r.user_id, 'date', r.d, 'time', left(r.start_time::text, 5), 'src_id', s.id, 'src_date', s.visit_date);
      if p_apply then
        mark := '【自動補完：前回記録（' || to_char(s.visit_date, 'FMMM/FMDD') || '）の写し・要確認 ' || stamp || '】' || chr(10);
        insert into public.kin_visit (visit_date, user_id, staff_name, service, start_time, end_time, content,
                                      sign_status, late_signed, staff_confirmed, sab_confirmed, autofill_at, autofill_src)
        select r.d, r.user_id, s.staff_name, r.service, r.start_time, r.end_time, left(mark || s.content, 1000),
               '未署名', 'はい', false, false, now(), 'kin_visit:' || s.id
        where not exists (select 1 from public.kin_visit v where v.user_id = r.user_id and v.visit_date = r.d
                            and abs(extract(epoch from v.start_time - r.start_time)) <= 3600);
      end if;
      n_fill := n_fill + 1;
      n_new := n_new + 1;
    end loop;

  else
    -- 茶夢：日誌で出席の行があり、支援内容が空の日だけ。実績記録票は未署名で空のときだけ同じ文を入れる。
    for r in
      select l.id line_id, l.user_id, j.journal_date d, j.staff_name journal_staff,
             c.id rec_id, c.signed_at, c.signature_data is not null has_sig, coalesce(btrim(c.support_note), '') rec_note
      from public.chamu_journal_line l join public.chamu_journal j on j.id = l.journal_id
      left join public.chamu_service_records c on c.user_id = l.user_id and c.service_date = j.journal_date
      where j.journal_date between p_from and p_to and l.present is true and coalesce(btrim(l.support_note), '') = ''
      order by j.journal_date
    loop
      if r.signed_at is not null or r.has_sig or r.rec_note <> '' then
        todo := todo || jsonb_build_object('kind', 'blank-signed', 'id', r.line_id, 'user_id', r.user_id, 'date', r.d, 'staff', '大坪シズカ');
        continue;
      end if;
      select l.id, j.journal_date, l.support_note into s
      from public.chamu_journal_line l join public.chamu_journal j on j.id = l.journal_id
      where l.user_id = r.user_id and j.journal_date < r.d and l.present is true
        and coalesce(btrim(l.support_note), '') <> '' and l.autofill_at is null and l.support_note not like '【自動補完%'
      order by j.journal_date desc limit 1;
      if s.id is null then
        todo := todo || jsonb_build_object('kind', 'no-source', 'id', r.line_id, 'user_id', r.user_id, 'date', r.d, 'staff', '大坪シズカ');
        continue;
      end if;
      items := items || jsonb_build_object('table', 'chamu_journal_line', 'id', r.line_id, 'rec_id', r.rec_id, 'user_id', r.user_id, 'date', r.d, 'src_id', s.id, 'src_date', s.journal_date);
      if p_apply then
        mark := left('【自動補完・未確認 ' || stamp || ' 写し元: ' || to_char(s.journal_date, 'YYYY-MM-DD') || '】' || chr(10) || s.support_note, 2000);
        update public.chamu_journal_line set support_note = mark, autofill_at = now(), autofill_src = 'chamu_journal_line:' || s.id
        where id = r.line_id and coalesce(btrim(support_note), '') = '';
        if r.rec_id is not null then
          update public.chamu_service_records set support_note = mark, autofill_at = now(), autofill_src = 'chamu_journal_line:' || s.id
          where id = r.rec_id and btrim(support_note) = '' and signed_at is null and signature_data is null;
        end if;
      end if;
      n_fill := n_fill + 1;
    end loop;
  end if;

  n_todo := jsonb_array_length(todo);

  -- 依頼：担当者ごとに1件（未完了があれば中身だけ差し替え、重ねない）。山川美恵子さんには出さない。
  if p_apply and n_todo > 0 then
    for r in
      select t->>'staff' staff, string_agg(
          to_char((t->>'date')::date, 'FMMM/FMDD') || coalesce(' ' || (t->>'time'), '') || ' ' || coalesce(u.name, '') || 'さん：' ||
          case t->>'kind' when 'no-row' then '予定はあるが記録がない' when 'blank-signed' then '署名済みで内容が空' else '内容が空（写せる前回記録なし）' end,
          chr(10) order by (t->>'date'), (t->>'time')) body, count(*) n
      from jsonb_array_elements(todo) t
      left join lateral (
        select k.name from public.kin_user k where p_office = '金斗雲' and k.id::text = t->>'user_id'
        union all select c.name from public.chamu_users c where p_office = '茶夢' and c.id::text = t->>'user_id'
      ) u on true
      where coalesce(t->>'staff', '') <> '' and replace(replace(t->>'staff', ' ', ''), '　', '') <> '山川美恵子'
      group by 1
    loop
      who := public.record_autofill_staff_uid(r.staff);
      if who is null then continue; end if;
      insert into public.staff_todo (assignee, title, status, note, link, office, source_key)
      values (who,
        case when p_office = '金斗雲' then '訪問記録の確認をお願いします（自動で埋められない枠 ' || r.n || '件）'
             else '茶夢の日誌の確認をお願いします（自動で埋められない日 ' || r.n || '件）' end,
        'open',
        left('毎週の記録埋めで、前回の記録を写せなかった分です。実際の内容を記入してください（' || stamp || '時点）。' || chr(10) || r.body, 1000),
        case when p_office = '金斗雲' then '#kin' else '#chamu/records' end,
        p_office,
        case when p_office = '金斗雲' then 'kin:autofill:' else 'chamu:autofill:' end || r.staff)
      on conflict (source_key) where source_key is not null and status <> 'done'
      do update set note = excluded.note;
      n_todo_staff := n_todo_staff + 1;
    end loop;
  end if;

  return jsonb_build_object('office', p_office, 'from', p_from, 'to', p_to, 'apply', p_apply,
    'filled', n_fill, 'created', n_new, 'todo_items', n_todo, 'todo_staff', n_todo_staff, 'fill', items, 'todo', todo);
end $$;

revoke all on function public.record_autofill(text, date, date, boolean) from public, anon, authenticated;
revoke all on function public.record_autofill_staff_uid(text) from public, anon, authenticated;

-- 週次の入口。期間は直近28日〜前日（日本時間）。初回の重複を避けるため、金斗雲は12/20、茶夢は12/19から動く。
create or replace function public.record_autofill_weekly(p_office text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Tokyo')::date;
begin
  if (p_office = '金斗雲' and today < date '2026-12-20') or (p_office = '茶夢' and today < date '2026-12-19') then
    return jsonb_build_object('skipped', 'before-start');
  end if;
  return public.record_autofill(p_office, today - 28, today - 1, true);
end $$;
revoke all on function public.record_autofill_weekly(text) from public, anon, authenticated;

-- 金斗雲：日曜 8:00 JST（= 土曜 23:00 UTC）。日曜9時の署名LINEより前。茶夢：土曜 9:00 JST（= 土曜 0:00 UTC）。
select cron.unschedule(jobid) from cron.job where jobname in ('kin-record-autofill', 'chamu-record-autofill');
select cron.schedule('kin-record-autofill', '0 23 * * 6', $$select public.record_autofill_weekly('金斗雲')$$);
select cron.schedule('chamu-record-autofill', '0 0 * * 6', $$select public.record_autofill_weekly('茶夢')$$);
