-- 提案（まだ実行しない）：「私への依頼」を、誰もポータルを開かなくても自動で「済」にするトリガー。
-- 画面側（todo_auto.js）は、依頼を開いたときに完了条件を確かめて済にする。このSQLは、その条件を満たした瞬間にDBで済にする補強。
-- どちらか片方だけでも動く（二重に済にしても、すでに済の行は触らない）。RLS・権限は変えない。既存データも書き換えない。
-- 実行するなら SQL Editor に貼って Run（再実行できる）。やめるときは末尾の「元にもどす」。
--
-- 対象（ポータルのデータだけで終わりが確実に分かるもの）：
--   leo:close:YYYY-MM:kakunin  … その月の確認リンクがぜんぶ「コピーした（line_sent_at）」か「保護者が確認済み」
--   leo:close:YYYY-MM:jippi    … その月の実費が1円以上の子ぜんぶに「送信済み」か「支払済み」
--   ht:研修ID:職員ID           … 研修テストの合格の記録（ht_records）が、依頼を出したあとに入った
--   esign:書類の種類:書類ID    … 書類が signed（署名済み）か paper（紙で登録）になった
--   banto:msg:N / banto:chair:N … 番頭さんの返事を本人が読んだ（banto_msg.staff_seen）
-- 画面側だけで判定する（DBに入れない）：月末チェック（leo:close:*:nikki）、上限管理（handoff）、個別支援計画（leo:plan:*）、
--   受給者証の日付（leo:cert:*）、ヒヤリハット・日誌の直し。判定が長い画面の規則（leoBuildMonthCheck・planChildStatus）を使うため。
-- 手動のまま：freeway:staff-info、kin:visit-*、banto:guide（案内は番頭さんの画面を開くと済）、手で出した依頼。
--
-- 済にした依頼には note に「自動で済（M/D HH:MM）：理由」が入る。「もどす」で未完了に戻した依頼（note に【手動に戻した】）は触らない。

create or replace function public.staff_todo_auto_close(p_key text, p_why text) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.staff_todo
     set status = 'done',
         note = left(coalesce(nullif(note, '') || '／', '') || '自動で済（' || to_char(timezone('Asia/Tokyo', now()), 'FMMM/FMDD HH24:MI') || '）：' || p_why, 1000),
         updated_at = now()
   where source_key = p_key and status <> 'done' and coalesce(note, '') not like '%【手動に戻した】%';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.staff_todo_auto_close(text, text) from public, anon, authenticated;

-- 実績確認
create or replace function public.leo_kakunin_auto_close(p_ym text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_ym is null or p_ym !~ '^\d{4}-\d{2}$' then return; end if;
  if not exists (select 1 from public.leo_confirm_links where month = p_ym) then return; end if;
  -- 実績のある子ぜんぶにリンクがある（画面と同じ：leo_confirm_make_links の対象）
  if exists (
    select 1 from (
      select distinct child c from public.leo_jisseki where to_char(day, 'YYYY-MM') = p_ym and coalesce(child, '') <> ''
      union select distinct child from public.leo_nikki where to_char(day, 'YYYY-MM') = p_ym and kind = '利用' and coalesce(child, '') <> '') x
    where not exists (select 1 from public.leo_confirm_links l where l.month = p_ym and l.child = x.c)) then return; end if;
  -- ぜんぶ「送った」か「確認済み」
  if exists (select 1 from public.leo_confirm_links l where l.month = p_ym and l.line_sent_at is null
             and not exists (select 1 from public.leo_confirmations c where c.token = l.token)) then return; end if;
  perform public.staff_todo_auto_close('leo:close:' || p_ym || ':kakunin',
    (substr(p_ym, 6)::int) || '月分の実績確認がぜんぶ「送った」か「確認済み」になりました');
  perform public.staff_todo_auto_close('leo:kakunin:' || p_ym, (substr(p_ym, 6)::int) || '月分の実績確認がぜんぶ「送った」か「確認済み」になりました');
end $$;
revoke all on function public.leo_kakunin_auto_close(text) from public, anon, authenticated;

create or replace function public.trg_leo_confirm_links_auto_close() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.leo_kakunin_auto_close(new.month); return new; end $$;
drop trigger if exists leo_confirm_links_auto_close on public.leo_confirm_links;
create trigger leo_confirm_links_auto_close after update of line_sent_at on public.leo_confirm_links
  for each row when (new.line_sent_at is not null) execute function public.trg_leo_confirm_links_auto_close();

create or replace function public.trg_leo_confirmations_auto_close() returns trigger
language plpgsql security definer set search_path = public as $$
declare m text;
begin select month into m from public.leo_confirm_links where token = new.token; perform public.leo_kakunin_auto_close(m); return new; end $$;
drop trigger if exists leo_confirmations_auto_close on public.leo_confirmations;
create trigger leo_confirmations_auto_close after insert on public.leo_confirmations
  for each row execute function public.trg_leo_confirmations_auto_close();

-- 実費請求
create or replace function public.trg_leo_jippi_auto_close() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.leo_jippi j where j.ym = new.ym
             and coalesce(j.lunch, 0) + coalesce(j.snack, 0) + coalesce(j.burden, 0) + coalesce(j.adjust_yen, 0) > 0) -- 金額のある子が1人以上
     and not exists (select 1 from public.leo_jippi j where j.ym = new.ym
             and coalesce(j.lunch, 0) + coalesce(j.snack, 0) + coalesce(j.burden, 0) + coalesce(j.adjust_yen, 0) > 0
             and not j.sent and j.paid_at is null) then
    perform public.staff_todo_auto_close('leo:close:' || new.ym || ':jippi', (substr(new.ym, 6)::int) || '月分の実費請求がぜんぶ「送信済み」か「支払済み」になりました');
  end if;
  return new;
end $$;
drop trigger if exists leo_jippi_auto_close on public.leo_jippi;
create trigger leo_jippi_auto_close after update of sent, paid_at on public.leo_jippi
  for each row when (new.sent or new.paid_at is not null) execute function public.trg_leo_jippi_auto_close();

-- 法定研修のテスト合格（依頼を出したあとの記録だけ）
create or replace function public.trg_ht_records_auto_close() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.passed = '合格' then
    update public.staff_todo
       set status = 'done',
           note = left(coalesce(nullif(note, '') || '／', '') || '自動で済（' || to_char(timezone('Asia/Tokyo', now()), 'FMMM/FMDD HH24:MI') || '）：研修テストの合格の記録があります', 1000),
           updated_at = now()
     where source_key = 'ht:' || new.training_id || ':' || new.staff_id and status <> 'done'
       and coalesce(note, '') not like '%【手動に戻した】%' and created_at <= coalesce(new.taken_at, now());
  end if;
  return new;
end $$;
drop trigger if exists ht_records_auto_close on public.ht_records;
create trigger ht_records_auto_close after insert on public.ht_records
  for each row execute function public.trg_ht_records_auto_close();

-- 電子署名・紙で登録
create or replace function public.trg_staff_docs_auto_close() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('signed', 'paper') and old.status is distinct from new.status then
    perform public.staff_todo_auto_close('esign:' || new.doc_type || ':' || new.id, '署名（または紙の登録）が済みました');
  end if;
  return new;
end $$;
drop trigger if exists staff_docs_auto_close on public.staff_docs;
create trigger staff_docs_auto_close after update of status on public.staff_docs
  for each row execute function public.trg_staff_docs_auto_close();

-- 番頭さんの返事を読んだ
create or replace function public.trg_banto_msg_auto_close() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.staff_seen is true and old.staff_seen is distinct from true then
    perform public.staff_todo_auto_close('banto:msg:' || new.id, '返事を読みました');
    perform public.staff_todo_auto_close('banto:chair:' || new.id, '返事を読みました');
  end if;
  return new;
end $$;
drop trigger if exists banto_msg_auto_close on public.banto_msg;
create trigger banto_msg_auto_close after update of staff_seen on public.banto_msg
  for each row execute function public.trg_banto_msg_auto_close();

-- 元にもどす（やめるとき）
-- drop trigger if exists leo_confirm_links_auto_close on public.leo_confirm_links;
-- drop trigger if exists leo_confirmations_auto_close on public.leo_confirmations;
-- drop trigger if exists leo_jippi_auto_close on public.leo_jippi;
-- drop trigger if exists ht_records_auto_close on public.ht_records;
-- drop trigger if exists staff_docs_auto_close on public.staff_docs;
-- drop trigger if exists banto_msg_auto_close on public.banto_msg;
