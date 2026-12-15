-- 【保留・未実行】T10 こども性暴力防止法 従事者研修の「担当者別依頼」。会長の確認後に実行する。
-- 実行すると staff_todo に6行が入る（レオの在籍職員。ht_staff で main_office='leo' または sub_offices に 'leo'）。
-- T01 と同じ形：source_key='ht:T10:<職員ID>'、office='レオ'、link='#ht/train/T10'、期限 2026-12-24。
-- notify_todo は source_key が 'ht:' で始まる行を通知しないので、メール等は出ない。受講して合格すると trigger ht_todo_done が自動で「済」にする。
-- 伊藤八重は研修対象外（名簿に居ないので入らない）。新しく入る職員は入職時に同じ形で1行ずつ追加する（source_key の職員IDだけ変える）。
-- 対象（2026-12-15 時点）：
--   S0001 齊藤 連（管理者） / S0002 中村 友香（保育士） / S0003 中村 文（保育士）
--   S0004 加藤 幸弘（児童指導員） / S0005 安藤 尚子（児童指導員） / S0014 横田 祥（生活支援員）
-- 再実行しても二重にならない（同じ source_key の未完了行があれば入れない）。
insert into public.staff_todo (id, assignee, title, status, due, note, created_by, link, office, source_key)
select
  (select coalesce(max(id), 0) from public.staff_todo) + row_number() over (order by s.id),
  coalesce(s.auth_user_id, (select u.id from auth.users u where lower(u.email) = lower(s.email))),
  '【法定研修】こども性暴力防止法 従事者研修（動画約17分→テスト提出）',
  'open',
  date '2026-12-24',
  '12月25日にこども性暴力防止法が施行されます。こどもと接する職員は、施行前（12月24日まで）に研修を受ける決まりです。要点動画（約17分）を見たら、法定研修の「こども性暴力防止法」から「テストを受ける」で10問と感想を入れてください。できるだけ勤務時間内に行ってください。動画 https://youtu.be/tK5ZpsTwRs0 ／ くわしく見たい人は標準版（全編 約94分・任意） https://www.youtube.com/playlist?list=PLlQ7HtehdR3Lw0MnIF2kMrT-MrxcABcQr ／ 国の説明会ライブ 12/22（火）15:00〜（視聴推奨） https://youtube.com/live/f8cZVUe6zYo',
  'f6fb62f6-a3fc-4c45-a2eb-7fdb9ecd6cf9',
  '#ht/train/T10',
  'レオ',
  'ht:T10:' || s.id
from public.ht_staff s
where s.status = '在籍'
  and (s.main_office = 'leo' or 'leo' = any (s.sub_offices))
  and s.name not like '%伊藤%八重%'
  and coalesce(s.auth_user_id, (select u.id from auth.users u where lower(u.email) = lower(s.email))) is not null
  and not exists (select 1 from public.staff_todo t where t.source_key = 'ht:T10:' || s.id and t.status <> 'done');
