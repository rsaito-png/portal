-- レオ 上限管理の送信（leo_jogan_send.js）。結果票（パターンA）・利用者負担額一覧表（パターンB）を相手事業所へ送る。
-- ポータルはPDFを作って「送信待ち」にするだけ。実際の送信は Grok Bot の送信係（Webhook → rsaito@ の Gmail）が行う。
-- 押せるのは leo_jg_staff()（会長・レオの管理者・請求担当）だけ。二重送信は一意索引で止める。再実行できる。

create table if not exists public.leo_jg_send (
  id bigserial primary key,
  ym text not null check (ym ~ '^\d{4}-\d{2}$'),
  child text not null check (char_length(child) between 1 and 100),
  doc_kind text not null check (doc_kind in ('kekka', 'ichiran')),
  doc_version int not null default 1,
  result_id bigint references public.leo_jg_result (id),
  office_id bigint references public.leo_jg_office (id),
  office_name text not null check (char_length(office_name) between 1 and 200),
  office_no text,
  to_email text check (to_email is null or to_email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  subject text not null check (char_length(subject) <= 300),
  body text not null check (char_length(body) <= 4000),
  filename text not null check (char_length(filename) <= 200),
  is_test boolean not null default false,
  status text not null default 'ready' check (status in ('ready', 'queued', 'sending', 'sent', 'failed', 'cancelled')),
  source text not null default 'portal' check (source in ('portal', 'manual_record')),
  payload jsonb,
  error text,
  gmail_id text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  queued_by uuid,
  queued_by_name text,
  queued_at timestamptz,
  sent_at timestamptz,
  note text
);
create index if not exists leo_jg_send_ym on public.leo_jg_send (ym, child);
-- 同じ月・児童・書類・版・宛先事業所は、本番で1回だけ（送信待ち・送信中・送信済みのどれか1件）
create unique index if not exists leo_jg_send_once on public.leo_jg_send (ym, child, doc_kind, doc_version, coalesce(office_no, office_name))
  where not is_test and status in ('queued', 'sending', 'sent');

create table if not exists public.leo_jg_send_pdf (
  send_id bigint primary key references public.leo_jg_send (id) on delete cascade,
  pdf_b64 text not null,
  bytes int
);

alter table public.leo_jg_send enable row level security;
alter table public.leo_jg_send_pdf enable row level security;
drop policy if exists jg_send_staff on public.leo_jg_send;
create policy jg_send_staff on public.leo_jg_send for select to authenticated using (public.leo_jg_staff());
drop policy if exists jg_send_pdf_staff on public.leo_jg_send_pdf;
create policy jg_send_pdf_staff on public.leo_jg_send_pdf for select to authenticated using (public.leo_jg_staff());
revoke all on public.leo_jg_send from anon;
revoke all on public.leo_jg_send_pdf from anon;
revoke insert, update, delete on public.leo_jg_send from authenticated;
revoke insert, update, delete on public.leo_jg_send_pdf from authenticated;
grant select on public.leo_jg_send to authenticated;
grant select on public.leo_jg_send_pdf to authenticated;

-- 他社管理の結果票を受け取ったときの記録（結果コードとレオの負担額）
alter table public.leo_jg_kanri_month add column if not exists leo_burden int check (leo_burden is null or leo_burden between 0 and 99999999);
alter table public.leo_jg_kanri_month add column if not exists received_at timestamptz;
alter table public.leo_jg_kanri add column if not exists contact_name text check (contact_name is null or char_length(contact_name) <= 100);

-- PDFと文面を「送信前の確認」として置く。同じ宛先の古い確認中は取り消す
create or replace function public.leo_jgs_prepare(
  p_ym text, p_child text, p_doc_kind text, p_doc_version int, p_result_id bigint,
  p_office_id bigint, p_office_name text, p_office_no text, p_to text,
  p_subject text, p_body text, p_filename text, p_payload jsonb, p_pdf_b64 text, p_is_test boolean)
returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_to text := nullif(btrim(coalesce(p_to, '')), ''); v_subj text := p_subject;
begin
  if not public.leo_jg_staff() then raise exception '会長・レオの管理者・請求担当のみ'; end if;
  if p_pdf_b64 is null or left(p_pdf_b64, 6) <> 'JVBERi' then raise exception 'PDFがありません'; end if;
  if length(p_pdf_b64) > 8000000 then raise exception 'PDFが大きすぎます'; end if;
  if coalesce(p_is_test, false) then
    v_to := 'rsaito@psr-seishinkai.org';   -- テストは齊藤さん宛てだけ
    if v_subj not like '【テスト】%' then v_subj := '【テスト】' || v_subj; end if;
  end if;
  update public.leo_jg_send set status = 'cancelled', note = '新しい確認で置き換え'
   where status = 'ready' and ym = p_ym and child = p_child and doc_kind = p_doc_kind
     and coalesce(office_no, office_name) = coalesce(p_office_no, p_office_name) and is_test = coalesce(p_is_test, false);
  insert into public.leo_jg_send (ym, child, doc_kind, doc_version, result_id, office_id, office_name, office_no, to_email,
    subject, body, filename, is_test, payload)
  values (p_ym, p_child, p_doc_kind, coalesce(p_doc_version, 1), p_result_id, p_office_id, p_office_name, nullif(p_office_no, ''), v_to,
    v_subj, p_body, p_filename, coalesce(p_is_test, false), p_payload)
  returning id into v_id;
  insert into public.leo_jg_send_pdf (send_id, pdf_b64, bytes) values (v_id, p_pdf_b64, (length(p_pdf_b64) * 3) / 4);
  return v_id;
end $$;
revoke all on function public.leo_jgs_prepare(text, text, text, int, bigint, bigint, text, text, text, text, text, text, jsonb, text, boolean) from public, anon;
grant execute on function public.leo_jgs_prepare(text, text, text, int, bigint, bigint, text, text, text, text, text, text, jsonb, text, boolean) to authenticated;

-- 「送信」ボタン。送信待ちにして、送信係へ知らせる（Webhook が未設定なら送信待ちのまま）
create or replace function public.leo_jgs_send(p_id bigint)
returns text
language plpgsql security definer set search_path = public as $$
declare r public.leo_jg_send; v_name text; v_url text; v_key text;
begin
  if not public.leo_jg_staff() then raise exception '会長・レオの管理者・請求担当のみ'; end if;
  select * into r from public.leo_jg_send where id = p_id for update;
  if r.id is null then raise exception '送信の記録がありません'; end if;
  if r.status <> 'ready' then raise exception 'この書類はもう%です', case r.status when 'sent' then '送信済み' when 'queued' then '送信待ち' when 'sending' then '送信中' else '取り消し済み' end; end if;
  if r.to_email is null then raise exception '宛先のメールアドレスがありません'; end if;
  if not r.is_test and exists (select 1 from public.leo_jg_send s where s.id <> r.id and not s.is_test and s.status in ('queued', 'sending', 'sent')
      and s.ym = r.ym and s.child = r.child and s.doc_kind = r.doc_kind and s.doc_version = r.doc_version
      and coalesce(s.office_no, s.office_name) = coalesce(r.office_no, r.office_name)) then
    raise exception '同じ書類をこの事業所へもう送っています（二重送信を止めました）';
  end if;
  select coalesce(full_name, nikki_name) into v_name from public.staff_profiles where user_id = auth.uid();
  update public.leo_jg_send set status = 'queued', queued_by = auth.uid(), queued_by_name = v_name, queued_at = now(), error = null where id = p_id;
  select v into v_url from public.private_config where k = 'leo_jgs_webhook_url';
  select v into v_key from public.private_config where k = 'leo_jgs_webhook_key';
  if v_url is not null and v_key is not null then
    perform net.http_post(url := v_url,
      body := jsonb_build_object('event', 'leo_jogan_send', 'send_id', p_id, 'is_test', r.is_test, 'ym', r.ym, 'office_name', r.office_name),
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key));
  end if;
  return 'queued';
end $$;
revoke all on function public.leo_jgs_send(bigint) from public, anon;
grant execute on function public.leo_jgs_send(bigint) to authenticated;

-- 取り消し（確認中・送信待ち・失敗のものだけ）
create or replace function public.leo_jgs_cancel(p_id bigint)
returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.leo_jg_staff() then raise exception '会長・レオの管理者・請求担当のみ'; end if;
  update public.leo_jg_send set status = 'cancelled', note = '画面で取り消し' where id = p_id and status in ('ready', 'queued', 'failed');
  if not found then raise exception '送信中・送信済みは取り消せません'; end if;
  return 'cancelled';
end $$;
revoke all on function public.leo_jgs_cancel(bigint) from public, anon;
grant execute on function public.leo_jgs_cancel(bigint) to authenticated;

-- 他社管理：届いた結果票の受領登録
create or replace function public.leo_jgs_receive(p_ym text, p_child text, p_result_kind int, p_leo_burden int, p_note text)
returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.leo_jg_staff() then raise exception '会長・レオの管理者・請求担当のみ'; end if;
  if p_result_kind not in (1, 2, 3) then raise exception '管理結果は1・2・3のどれかです'; end if;
  if p_leo_burden is null or p_leo_burden < 0 then raise exception 'レオの負担額を入れてください'; end if;
  if not exists (select 1 from public.leo_jg_kanri where child = p_child) then raise exception '上限管理の一覧にない児童です'; end if;
  insert into public.leo_jg_kanri_month (ym, child, result_kind, status, note, leo_burden, received_at)
  values (p_ym, p_child, p_result_kind, '結果票受領（管理結果【' || p_result_kind || '】）', nullif(btrim(coalesce(p_note, '')), ''), p_leo_burden, now())
  on conflict (ym, child) do update set result_kind = excluded.result_kind, status = excluded.status,
    note = coalesce(excluded.note, leo_jg_kanri_month.note), leo_burden = excluded.leo_burden, received_at = excluded.received_at;
  return 'ok';
end $$;
revoke all on function public.leo_jgs_receive(text, text, int, int, text) from public, anon;
grant execute on function public.leo_jgs_receive(text, text, int, int, text) to authenticated;
