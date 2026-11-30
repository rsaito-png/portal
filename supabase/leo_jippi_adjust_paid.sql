-- レオ実費：翌月調整（adjust_yen）と支払い状態（paid_at）。2026-11-30
-- 再実行できる。既存の金額は変えない（列を足し、確認ページの合計関数を置き換えるだけ）。
-- 支払いリンクは作らない。adjust_yen の値の書き込みはこのファイルではしない。
alter table public.leo_jippi add column if not exists adjust_yen int not null default 0;
alter table public.leo_jippi add column if not exists adjust_note text;
alter table public.leo_jippi add column if not exists paid_at timestamptz;
alter table public.leo_jippi add column if not exists paid_note text;
alter table public.leo_jippi add column if not exists square_payment_link_id text;
alter table public.leo_jippi add column if not exists square_order_id text;
alter table public.leo_jippi add column if not exists square_payment_id text;
alter table public.leo_jippi drop constraint if exists leo_jippi_adjust_note_len;
alter table public.leo_jippi add constraint leo_jippi_adjust_note_len check (adjust_note is null or char_length(adjust_note) <= 500);
alter table public.leo_jippi drop constraint if exists leo_jippi_paid_note_len;
alter table public.leo_jippi add constraint leo_jippi_paid_note_len check (paid_note is null or char_length(paid_note) <= 500);
comment on column public.leo_jippi.adjust_yen is 'お昼・おやつ・利用料とは別の差し引き（円）。負のときは減額。支払いリンクの金額は lunch+snack+burden+adjust_yen。';
comment on column public.leo_jippi.adjust_note is '調整の理由。';
comment on column public.leo_jippi.paid_at is 'Square で支払いが完了した日時。一意に結び付けられたときだけ入る。';
comment on column public.leo_jippi.paid_note is '入金を反映したときのメモ。';
comment on column public.leo_jippi.square_payment_link_id is 'Square の支払いリンク ID。入金の突き合わせに使う。';
comment on column public.leo_jippi.square_order_id is 'Square の注文 ID。入金の突き合わせに使う。';
comment on column public.leo_jippi.square_payment_id is 'Square の支払い ID。同じ入金を二度入れないために使う。';

alter table public.leo_confirmations add column if not exists jippi_adjust integer;
comment on column public.leo_confirmations.jippi_adjust is '送信時点の調整額（円）。null は調整列を載せる前の回答。保護者が送った値ではない。';

create or replace function public.leo_confirm_get(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  l public.leo_confirm_links%rowtype;
  lunch int := 0;
  snack int := 0;
  burden int := 0;
  adjust int := 0;
  charge int := 0;
  pay text;
  pay_amt int;
  found_j boolean := false;
  days jsonb;
  d_lunch bigint;
  d_snack bigint;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{48}$' then return null; end if;
  select * into l from public.leo_confirm_links where token = p_token;
  if not found then return null; end if;
  select j.lunch, j.snack, j.burden, j.adjust_yen, j.pay_link, j.pay_link_amount
    into lunch, snack, burden, adjust, pay, pay_amt
    from public.leo_jippi j where j.ym = l.month and j.child = l.child;
  found_j := found;
  if not found_j then
    lunch := 0; snack := 0; burden := 0; adjust := 0; pay := null;
  else
    lunch := coalesce(lunch, 0); snack := coalesce(snack, 0); burden := coalesce(burden, 0); adjust := coalesce(adjust, 0);
    charge := lunch + snack + burden + adjust;
    if charge <= 0 or pay is null or pay !~ '^https://' then pay := null; end if;
    -- 古い金額で作ったリンク（または金額の分からないリンク）は出さない
    if pay is not null and (pay_amt is null or pay_amt <> charge) then pay := null; end if;
  end if;
  charge := lunch + snack + burden + adjust;
  if found_j and lunch + snack > 0 then
    select coalesce(sum(d.lunch), 0), coalesce(sum(d.snack), 0),
           jsonb_agg(jsonb_build_object('day', d.day, 'lunch', d.lunch, 'snack', d.snack) order by d.day) filter (where d.lunch > 0 or d.snack > 0)
      into d_lunch, d_snack, days
      from public.leo_jippi_day d where d.ym = l.month and d.child = l.child;
    if d_lunch <> lunch or d_snack <> snack then days := null; end if;
  end if;
  return jsonb_build_object(
    'child', l.child, 'month', l.month,
    'rows', coalesce((select jsonb_agg(jsonb_build_object('day', j.day, 'status', j.status, 'start', j.start_time, 'end', j.end_time) order by j.day)
                      from public.leo_jisseki j where j.child = l.child and to_char(j.day, 'YYYY-MM') = l.month), '[]'::jsonb),
    -- total は Square の請求額と同じ（お昼代＋おやつ代＋利用料＋調整）
    'jippi', jsonb_build_object('found', found_j, 'lunch', lunch, 'snack', snack, 'burden', burden, 'adjust_yen', adjust, 'total', charge, 'pay_link', pay, 'days', days),
    'last', (select jsonb_build_object('confirm', c.confirm, 'parent', c.parent_name, 'at', c.submitted_at)
             from public.leo_confirmations c where c.token = l.token order by c.id desc limit 1));
end $$;
revoke all on function public.leo_confirm_get(text) from public;
grant execute on function public.leo_confirm_get(text) to anon, authenticated;

create or replace function public.leo_confirm_submit(p_token text, p_confirm text, p_parent text, p_comment text, p_signature text)
returns text language plpgsql security definer set search_path = public as $$
declare
  l public.leo_confirm_links%rowtype;
  lunch int := 0;
  snack int := 0;
  burden int := 0;
  adjust int := 0;
  found_j boolean := false;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{48}$' then raise exception 'リンクが正しくありません'; end if;
  select * into l from public.leo_confirm_links where token = p_token;
  if not found then raise exception 'リンクが正しくありません'; end if;
  if (select count(*) from public.leo_confirmations where token = p_token and submitted_at > now() - interval '1 hour') >= 5
    then raise exception '送信が多すぎます。時間をおいてください'; end if;
  select j.lunch, j.snack, j.burden, j.adjust_yen into lunch, snack, burden, adjust from public.leo_jippi j where j.ym = l.month and j.child = l.child;
  found_j := found;
  if not found_j then lunch := 0; snack := 0; burden := 0; adjust := 0;
  else lunch := coalesce(lunch, 0); snack := coalesce(snack, 0); burden := coalesce(burden, 0); adjust := coalesce(adjust, 0); end if;
  insert into public.leo_confirmations (token, confirm, parent_name, comment, signature, jippi_found, jippi_lunch, jippi_snack, jippi_burden, jippi_adjust)
    values (p_token, p_confirm, trim(p_parent), nullif(trim(coalesce(p_comment, '')), ''), nullif(p_signature, ''), found_j, lunch, snack, burden, adjust);
  return 'ok';
end $$;
revoke all on function public.leo_confirm_submit(text, text, text, text, text) from public;
grant execute on function public.leo_confirm_submit(text, text, text, text, text) to anon, authenticated;
