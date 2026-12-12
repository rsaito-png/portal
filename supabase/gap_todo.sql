-- 抜け一覧：毎週土曜 9:00 JST に、職員別の依頼（staff_todo）を登録する。秘書の土曜の抜け検知と同じ source_key の形。
-- 会長承認 2026-12-12 8:54。初回は 2026-12-19（それより前は cron 側で何もしない）。
-- 決まり：会長本人の分は依頼にしない／未署名は直近5日を除く／自動補完の行は除く／
--   利用者1人について全職員分が未署名（gap_private.items.ambiguous）は依頼にせず画面に印だけ／
--   同じ職員・同じ種類で開いている依頼があれば重ねない（日付違いも含む）／期限は2週間後／
--   署名を特定の職員が取る利用者（gap_private.sign_assign）は依頼にしない／
--   宮本さんには依頼しない、金斗雲の依頼を山川さんには出さない（会長指示）。
create or replace function public.gap_register_todos(p_apply boolean default false)
returns table(office text, kind text, staff_name text, assignee uuid, n int, oldest date, newest date, source_key text, action text)
language plpgsql security definer set search_path = public, gap_private as $$
declare
  v_today date := (now() at time zone 'Asia/Tokyo')::date;
  r record;
begin
  for r in
    with base as (
      select i.office, case when i.kind = 'unsigned' then 'sign' else 'blank' end as k, i.staff_name, i.item_date
      from gap_private.items i
      where i.office in ('金斗雲', '茶夢') and i.kind in ('unsigned', 'empty')
        and not i.is_chair and not i.ambiguous
        and not coalesce(i.assigned_sign, false) -- 署名を特定の職員が水曜の連絡で取る利用者は、土曜の依頼にしない
        and coalesce(gap_private.nm(i.staff_name), '') <> ''
        and (i.kind <> 'unsigned' or i.age_days > 5)
        and gap_private.nm(i.staff_name) not like '宮本%'
        and not (i.office = '金斗雲' and gap_private.nm(i.staff_name) like '山川%')
    ),
    g as (
      select b.office, b.k, b.staff_name, count(*)::int n, min(b.item_date) oldest, max(b.item_date) newest from base b group by 1, 2, 3
    )
    select g.*, (select p.user_id from public.staff_profiles p where p.active
                   and (gap_private.nm(p.full_name) = gap_private.nm(g.staff_name) or gap_private.nm(p.nikki_name) = gap_private.nm(g.staff_name))
                   order by p.is_chair limit 1) as uid,
           case g.office when '金斗雲' then 'kin:' || case g.k when 'sign' then 'sign-missing' else 'visit-blank' end
                         else 'chamu:' || case g.k when 'sign' then 'sign-missing' else 'record-blank' end end
             || ':' || gap_private.nm(g.staff_name) as prefix
    from g
  loop
    office := r.office; kind := r.k; staff_name := r.staff_name; assignee := r.uid; n := r.n; oldest := r.oldest; newest := r.newest;
    source_key := r.prefix || ':' || to_char(v_today, 'YYYY-MM-DD');
    if r.uid is null then action := 'skip_no_account';
    elsif exists (select 1 from public.staff_profiles p where p.user_id = r.uid and p.is_chair) then action := 'skip_chair';
    elsif exists (select 1 from public.staff_todo t where t.status <> 'done'
                    and (t.source_key like r.prefix || ':%'
                         or (r.office = '茶夢' and t.assignee = r.uid and t.source_key like 'chamu:check:%'))) then action := 'skip_open';
    else
      action := 'create';
      if p_apply then
        insert into public.staff_todo (assignee, title, status, due, note, link, office, source_key)
        values (r.uid,
          case when r.office = '金斗雲' and r.k = 'sign' then '訪問記録の署名がまだのものが' || r.n || '件あります（' || to_char(r.oldest, 'FMMM/FMDD') || '〜' || to_char(r.newest, 'FMMM/FMDD') || '）'
               when r.office = '金斗雲' then '訪問記録の内容が未記入です（' || r.n || '件・' || to_char(r.oldest, 'FMMM/FMDD') || '〜' || to_char(r.newest, 'FMMM/FMDD') || '）'
               when r.k = 'sign' then '【茶夢】実績記録票の利用者署名がまだのものが' || r.n || '件あります（' || to_char(r.oldest, 'FMMM/FMDD') || '〜' || to_char(r.newest, 'FMMM/FMDD') || '）'
               else '【茶夢】支援記録の内容が空欄です（' || r.n || '件・' || to_char(r.oldest, 'FMMM/FMDD') || '〜' || to_char(r.newest, 'FMMM/FMDD') || '）' end,
          'open', v_today + 14,
          case when r.k = 'sign' then 'ポータルの記録で「未署名」のものです。利用者さんの署名をいただいてください。（毎週土曜の自動点検・抜け一覧）'
               else 'ポータルの記録で内容が空欄のものです。記入をお願いします。（毎週土曜の自動点検・抜け一覧）' end,
          case when r.office = '金斗雲' and r.k = 'sign' then '#kintoun/check' when r.office = '金斗雲' then '#kintoun/visit' else '#chamu/records' end,
          r.office, source_key)
        on conflict do nothing;
      end if;
    end if;
    return next;
  end loop;
end $$;
revoke all on function public.gap_register_todos(boolean) from public, anon, authenticated;

-- 毎週土曜 9:00 JST（UTC 0:00）。2026-12-19 より前は何もしない（12/12 は秘書のルーチンが動くため）
select cron.schedule('gap-todo-weekly', '0 0 * * 6',
  $c$select public.gap_register_todos(true) where (now() at time zone 'Asia/Tokyo')::date >= date '2026-12-19'$c$);
