-- レオ 実費請求：利用料の自動計算（2026-12-11）
-- 画面（#leo/jippi）の「計算した利用料を入れる」ボタンが、手で直した利用料を上書きしないための印を足す。
--   burden_manual … 職員が手で入れた利用料なら true。ボタンはこの行の利用料を変えない。
--   burden_source … ボタンで入れたときの根拠（「無償化」「上限管理なし…」など）。手入力のときは null。
-- 最初に列を足すとき、すでに利用料が入っている行（これまで手打ちしたもの）は手入力として印をつける。
-- 何度流しても同じ結果になる（2回目以降は印をつけ直さない）。支払いリンク・お昼代・おやつ代・利用料の値は変えない。
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'leo_jippi' and column_name = 'burden_manual') then
    alter table public.leo_jippi add column burden_manual boolean not null default false;
    update public.leo_jippi set burden_manual = true where coalesce(burden, 0) <> 0;
  end if;
end $$;
alter table public.leo_jippi add column if not exists burden_source text;
comment on column public.leo_jippi.burden_manual is '利用料を職員が手で入れたら true（自動計算のボタンは上書きしない）';
comment on column public.leo_jippi.burden_source is '自動計算で入れた利用料の根拠（手入力のときは null）';
notify pgrst, 'reload schema';
