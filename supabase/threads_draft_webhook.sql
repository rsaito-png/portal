-- レオ「Threads下書き作成」ボタン用。webhook の秘密は private_config にだけ保存（リポジトリには書かない）。
-- 投入: insert into private_config values ('threads_draft_webhook_secret','<secret>') on conflict (k) do update set v=excluded.v;
-- Edge Function notify-threads-draft が Function secret に無いとき、この値を読む。
create table if not exists private_config (k text primary key, v text not null);
alter table private_config enable row level security;
revoke all on private_config from anon, authenticated;
