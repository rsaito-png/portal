-- 番頭さん：会長への取り次ぎをやめ、すべて雑談あつかい（会長から本文が見えない）にする（2026-12-29 会長指示）
-- 新しい投稿は、AIが返事をする前でも is_chat=true になるように既定値を true にする。
alter table public.banto_msg alter column is_chat set default true;
-- これまでのやり取りも会長から見えないようにする。
update public.banto_msg set is_chat = true where is_chat is not true;
