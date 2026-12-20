-- 金斗雲の利用者台帳にサービス終了日を追加し、終了済み利用者を抜け一覧・自動記録埋めの対象から外す（本番適用済み: migration kin_user_contract_end）
alter table public.kin_user add column if not exists contract_end date;
comment on column public.kin_user.contract_end is 'サービス終了日。入っている利用者は終了扱いで、ふだんの一覧・入力候補・抜けチェック・自動記録埋め・LINE送信から外れる（終了日当日までは対象）';
-- 抜け一覧 gap_private.items と自動記録埋め record_autofill の変更は supabase/gap_list.sql と supabase/record_autofill.sql を参照
