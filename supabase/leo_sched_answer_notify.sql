-- 2026-12-22 ゆか先生OK：来月の利用予定（yotei.html）に保護者から回答が届いたら、個別支援計画の同意と同じ Google Chat 管理職用スペースへ知らせる。
-- レオ専用（leo_schedule_answer だけに付ける。金斗雲・茶夢には影響しない）。出し直し（同じリンクからの再回答）も毎回知らせる。
-- 児童名は依頼（leo_schedule_request）の名前を使う（古い回答には名だけの表記があるため）。通知でエラーが出ても、保護者の回答の保存は失敗させない（trg_notify_jf と同じ）。
-- 過去の回答は後から知らせない（付けた後の新しい回答だけ）。
create or replace function public.trg_notify_sched_answer() returns trigger language plpgsql security definer set search_path = public as $$
declare c text;
begin
  begin
    select child into c from leo_schedule_request where id = new.request_id;
    perform notify_enqueue('mgr', '来月の予定',
      '📅 ' || coalesce(c, new.child, '') || 'さんの保護者から、来月の利用予定（' || extract(year from new.month)::int || '年' || extract(month from new.month)::int || '月分）の回答が届きました。',
      'https://rsaito-png.github.io/portal/#leo/yotei', 'レオ');
  exception when others then
    raise warning 'notify_sched_answer failed: %', sqlerrm;
  end;
  return new;
end $$;
drop trigger if exists notify_sched_answer on public.leo_schedule_answer;
create trigger notify_sched_answer after insert on public.leo_schedule_answer for each row execute function public.trg_notify_sched_answer();
