-- レオ 利用料実費請求（利用料・お昼代・おやつ代）。月別・児童別。2026-10-16
-- 読む・書く：can_manage（児発管・事務・管理者）。再実行できる。
-- 支払いリンクは jippi-checkout が Square で作り pay_link に保存する（トークンはここに置かない）。
-- pay_link_amount はリンクを作ったときの lunch+snack+burden+adjust_yen（円）。同じなら作り直さない。
-- 金額が変わったあとの古いリンクは無効化しない（新しい URL で上書きするだけ）。
-- burden は利用者負担額（円）。職員が手打ちする。お昼・おやつの取り込みでは上書きしない。
create table if not exists public.leo_jippi (
  ym text not null check (ym ~ '^\d{4}-\d{2}$'),
  child text not null,
  guardian text,
  lunch int not null default 0 check (lunch >= 0),
  snack int not null default 0 check (snack >= 0),
  burden int not null default 0 check (burden >= 0),
  pay_link text check (pay_link is null or pay_link ~ '^https://'),
  pay_link_amount int check (pay_link_amount is null or pay_link_amount >= 0),
  sent boolean not null default false,
  sent_at timestamptz, sent_by uuid references auth.users(id),
  note text check (char_length(note) <= 500),
  imported_at timestamptz not null default now(),
  primary key (ym, child)
);
-- 既存の表には create table では列が増えないので、こちらで足す
alter table public.leo_jippi add column if not exists pay_link_amount int check (pay_link_amount is null or pay_link_amount >= 0);
comment on column public.leo_jippi.pay_link_amount is '支払いリンクを作ったときの lunch+snack+burden+adjust_yen（円）。同じなら作り直さない。古い Square リンクは無効化しない。';
alter table public.leo_jippi add column if not exists burden int not null default 0 check (burden >= 0);
comment on column public.leo_jippi.burden is '利用者負担額（円）。職員が手打ちする。お昼代・おやつ代の取り込みでは上書きしない。Square の支払額は lunch+snack+burden+adjust_yen。';
alter table public.leo_jippi enable row level security;
drop policy if exists jippi_all on public.leo_jippi;
create policy jippi_all on public.leo_jippi for all to authenticated using (public.can_manage_for('レオ')) with check (public.can_manage_for('レオ'));
-- 保護者はログインなしの確認リンク（leo_confirm_get）だけで自分の行を見る。表の直接読みは渡さない
revoke all on table public.leo_jippi from anon;
-- jippi-checkout が本人の JWT で can_manage() を呼ぶ
grant execute on function public.can_manage() to authenticated;

-- 翌月調整と支払い状態（2026-11-30）
alter table public.leo_jippi add column if not exists adjust_yen int not null default 0;
alter table public.leo_jippi add column if not exists adjust_note text check (adjust_note is null or char_length(adjust_note) <= 500);
alter table public.leo_jippi add column if not exists paid_at timestamptz;
alter table public.leo_jippi add column if not exists paid_note text check (paid_note is null or char_length(paid_note) <= 500);
alter table public.leo_jippi add column if not exists square_payment_link_id text;
alter table public.leo_jippi add column if not exists square_order_id text;
alter table public.leo_jippi add column if not exists square_payment_id text;
comment on column public.leo_jippi.adjust_yen is 'お昼・おやつ・利用料とは別の差し引き（円）。負のときは減額。支払いリンクの金額は lunch+snack+burden+adjust_yen。';
comment on column public.leo_jippi.adjust_note is '調整の理由。保護者の確認ページと職員の実費画面に出す。';
comment on column public.leo_jippi.paid_at is 'Square で支払いが完了した日時。一意に結び付けられたときだけ入る。';
comment on column public.leo_jippi.paid_note is '入金を反映したときのメモ。';
comment on column public.leo_jippi.square_payment_link_id is 'Square の支払いリンク ID。入金の突き合わせに使う。';
comment on column public.leo_jippi.square_order_id is 'Square の注文 ID。入金の突き合わせに使う。';
comment on column public.leo_jippi.square_payment_id is 'Square の支払い ID。同じ入金を二度入れないために使う。';
