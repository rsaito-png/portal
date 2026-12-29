-- 移動支援（四日市市 地域生活支援事業）＋ 利用者別 土日スケジュール（支給量）。
-- 既存の nicchu_can() で権限制御（RLS）。適用は Supabase SQL Editor で実行（再実行可）。
-- 実名・受給者証番号・秘密鍵はこのファイルに置かない。

-- 日中一時の利用者にも受給者証の月支給量（時間）を持たせる
alter table public.nicchu_user add column if not exists supply_hours numeric(5,1) check (supply_hours is null or supply_hours between 0 and 744);

-- 1. 移動支援 利用者台帳
create table if not exists public.ido_user (
  id bigint generated always as identity primary key,
  name text not null unique check (char_length(name) between 1 and 100),
  kana text check (char_length(kana) <= 100),
  recipient_no text check (recipient_no is null or recipient_no ~ '^[0-9]{1,10}$'),
  municipality text not null default '四日市市' check (char_length(municipality) <= 40),
  support_type text not null default '身体介護なし' check (support_type in ('身体介護あり', '身体介護なし')),
  supply_hours numeric(5,1) check (supply_hours is null or supply_hours between 0 and 744),
  copay_limit int not null default 0 check (copay_limit >= 0),
  contract_start date,
  contract_end date,
  active boolean not null default true,
  sort int not null default 0,
  updated_at timestamptz not null default now()
);

-- 2. 移動支援 支援記録（署名はポータルで受けず、印刷後に確認印）
create table if not exists public.ido_record (
  id bigint generated always as identity primary key,
  user_id bigint not null references public.ido_user(id) on delete cascade,
  service_date date not null,
  start_time time not null,
  end_time time not null,
  actual_minutes int generated always as (
    (extract(epoch from (end_time - start_time)) / 60)::int
  ) stored,
  support_type text not null default '身体介護なし' check (support_type in ('身体介護あり', '身体介護なし')),
  origin text check (char_length(origin) <= 120),
  destination text check (char_length(destination) <= 120),
  helper_name text not null check (char_length(helper_name) between 1 and 60),
  staff_name text not null check (char_length(staff_name) between 1 and 60),
  activity text check (char_length(activity) <= 2000),
  state text check (char_length(state) <= 2000),
  expense_note text check (char_length(expense_note) <= 200),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  check (end_time > start_time)
);
create index if not exists ido_record_date_idx on public.ido_record (service_date, user_id);

-- 3. 移動支援 事業所・請求単価設定（四日市市 第6・7・8号様式用）
create table if not exists public.ido_office (
  id int primary key check (id = 1),
  office_no text check (office_no is null or office_no ~ '^[0-9]{1,10}$'),
  corp_name text not null default '一般社団法人 心理社会的リハビリテーション・星心会' check (char_length(corp_name) <= 200),
  office_name text not null default '星心会レスパイトスタジオ' check (char_length(office_name) <= 200),
  address text not null default '三重県四日市市山城町59-4' check (char_length(address) <= 200),
  rep_name text not null default '代表理事 齊藤連' check (char_length(rep_name) <= 100),
  tel text check (char_length(tel) <= 40),
  unit_price_body int not null default 1800 check (unit_price_body >= 0),
  unit_price_no_body int not null default 1000 check (unit_price_no_body >= 0),
  updated_at timestamptz not null default now()
);
insert into public.ido_office(id) values (1) on conflict (id) do nothing;

-- 4. 利用者別 土日スケジュール（移動支援・日中一時 共通）
create table if not exists public.ido_weekend_plan (
  id bigint generated always as identity primary key,
  service_kind text not null check (service_kind in ('移動支援', '日中一時')),
  user_id bigint not null,
  plan_date date not null,
  start_time time not null default '09:00',
  end_time time not null default '12:00',
  memo text check (char_length(memo) <= 200),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  check (end_time > start_time),
  unique (service_kind, user_id, plan_date)
);
create index if not exists ido_weekend_plan_date_idx on public.ido_weekend_plan (plan_date, service_kind);

-- 5. 移動支援 利用契約書類（文面・署名ログ・1回限りトークン）
create table if not exists public.ido_doc_type (
  code text primary key check (code ~ '^[a-z0-9_]{1,30}$'),
  label text not null check (char_length(label) between 1 and 80),
  version text not null default 'R8.12' check (char_length(version) <= 20),
  body text not null,
  sort int not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.ido_doc_log (
  id bigint generated always as identity primary key,
  user_id bigint not null references public.ido_user(id) on delete cascade,
  doc_code text not null references public.ido_doc_type(code),
  version text not null,
  method text not null check (method in ('本人', 'ご家族', '署名困難', 'あとで署名', '紙で署名済み')),
  agent_name text check (char_length(agent_name) <= 100),
  agent_relation text check (char_length(agent_relation) <= 60),
  reason text check (char_length(reason) <= 500),
  signature text check (signature is null or (signature like 'data:image/png;base64,%' and char_length(signature) <= 300000)),
  explainer text check (char_length(explainer) <= 100),
  memo text check (char_length(memo) <= 500),
  signed_on date,
  signed_at timestamptz not null default now()
);

create table if not exists public.ido_doc_token (
  token text primary key check (token ~ '^[0-9a-f]{48}$'),
  user_id bigint not null references public.ido_user(id) on delete cascade,
  docs text[] not null,
  explainer text not null check (char_length(explainer) between 1 and 100),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

-- 初期文面（四日市市 移動支援事業 たたき台。画面からいつでも編集可）
insert into public.ido_doc_type(code, label, version, sort, body) values
('keiyaku', '移動支援 利用契約書', 'R8.12', 1,
E'四日市市障害者（児）移動支援事業 利用契約書\n\n利用者：{氏名} 様（以下「甲」といいます。）\n事業者：一般社団法人 心理社会的リハビリテーション・星心会（以下「乙」といいます。）\n\n第1条（目的）\n乙は、四日市市障害者（児）移動支援事業実施要綱に基づき、甲の社会生活上必要不可欠な外出及び余暇活動等の社会参加のための外出を支援し、甲の自立と社会参加の促進を図ることを目的として、移動支援サービスを提供します。\n\n第2条（契約期間）\n本契約の有効期間は、契約締結日から受給者証記載の支給決定期間満了日までとします。ただし、期間満了の7日前までに甲又は乙から終了の申し出がないときは、引き続き更新されるものとします。\n\n第3条（サービスの内容と記録）\n1. 乙は、甲の受給者証記載の支給量の範囲内で移動支援を提供します。\n2. 乙はサービス提供ごとに支援記録を作成し、月ごとに実績記録票を作成して甲の確認を受けます。\n\n第4条（利用者負担額等）\n1. 甲は、四日市市が定める利用者負担上限月額の範囲内で利用者負担額を支払います。\n2. 外出に伴う公共交通機関の運賃、入場料及び支援員の同行に要する実費等は、甲の負担とします。\n\n第5条（秘密保持及び緊急時の対応）\n乙は、正当な理由なく業務上知り得た甲及び家族の秘密を漏らしません。支援中に体調急変等が生じた場合は、速やかに家族及び関係機関へ連絡します。'),
('jusetsu', '移動支援 重要事項説明書', 'R8.12', 2,
E'四日市市障害者（児）移動支援事業 重要事項説明書\n\n利用者：{氏名} 様\n\n1. 事業者の概要\n法人名：一般社団法人 心理社会的リハビリテーション・星心会\n事業所名：星心会レスパイトスタジオ\n所在地：三重県四日市市山城町59-4\n\n2. 事業の目的と運営方針\n屋外での移動が困難な障害者（児）に対し、外出時の移動支援を行うことで、地域における自立生活及び社会参加を促します。\n\n3. サービス提供時間・実施地域\n実施地域：四日市市（その他相談に応じます）\n営業日・時間：土日祝日を含む事前予約制\n\n4. 利用料金・実費\n・四日市市移動支援事業の定める基準額に基づく利用者負担額（受給者証記載の上限月額まで）\n・外出時の交通費、飲食代、施設入場料等の実費（支援員同行分を含む場合は事前説明のうえご負担いただきます）\n\n5. 事故発生時・苦情相談窓口\n事故発生時は速やかに連絡・記録し、必要な措置を講じます。サービスに関するご相談・苦情は事業所管理者までお申し出ください。'),
('kojin', '個人情報使用同意書', 'R8.12', 3,
E'個人情報使用同意書\n\n利用者：{氏名} 様\n\n一般社団法人 心理社会的リハビリテーション・星心会が提供する移動支援サービスの実施にあたり、サービス担当者会議、関係医療機関・相談支援事業所・四日市市等との連携及び請求事務に必要な範囲で、私及び家族の個人情報を使用することに同意します。')
on conflict (code) do nothing;

-- RLS 設定（全テーブル有効・anon 遮断・nicchu_can() のみ許可）
do $$
declare tbl text;
begin
  foreach tbl in array array['ido_user','ido_record','ido_office','ido_weekend_plan','ido_doc_type','ido_doc_log','ido_doc_token'] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('drop policy if exists %I_rw on public.%I', tbl, tbl);
    execute format('create policy %I_rw on public.%I for all to authenticated using (public.nicchu_can()) with check (public.nicchu_can())', tbl, tbl);
    execute format('revoke all on public.%I from anon, public', tbl);
    execute format('grant select, insert, update, delete on public.%I to authenticated', tbl);
  end loop;
end $$;

-- 署名リンク発行 RPC（ログイン職員のみ）
create or replace function public.ido_doc_issue(p_user_id bigint, p_docs text[], p_explainer text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare tok text;
begin
  if not public.nicchu_can() then raise exception '権限がありません'; end if;
  tok := encode(gen_random_bytes(24), 'hex');
  update public.ido_doc_token set used_at = now() where user_id = p_user_id and used_at is null;
  insert into public.ido_doc_token(token, user_id, docs, explainer, expires_at)
  values (tok, p_user_id, p_docs, p_explainer, now() + interval '7 days');
  return tok;
end $$;
revoke all on function public.ido_doc_issue(bigint, text[], text) from public, anon;
grant execute on function public.ido_doc_issue(bigint, text[], text) to authenticated;

-- 紙で署名済み記録 RPC（ログイン職員のみ）
create or replace function public.ido_doc_mark_paper(p_user_id bigint, p_doc text, p_signed_on date, p_memo text default '')
returns void
language plpgsql
security definer
set search_path = public
as $$
declare ver text;
begin
  if not public.nicchu_can() then raise exception '権限がありません'; end if;
  select version into ver from public.ido_doc_type where code = p_doc;
  insert into public.ido_doc_log(user_id, doc_code, version, method, signed_on, memo)
  values (p_user_id, p_doc, coalesce(ver, 'R8.12'), '紙で署名済み', p_signed_on, nullif(trim(p_memo), ''));
  if p_doc = 'keiyaku' then
    update public.ido_user set contract_start = coalesce(contract_start, p_signed_on), updated_at = now() where id = p_user_id;
  end if;
end $$;
revoke all on function public.ido_doc_mark_paper(bigint, text, date, text) from public, anon;
grant execute on function public.ido_doc_mark_paper(bigint, text, date, text) to authenticated;

-- 本人向け署名画面用 RPC（トークン検証のみ許可）
create or replace function public.ido_doc_get(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare tk public.ido_doc_token; un text; ds jsonb;
begin
  select * into tk from public.ido_doc_token where token = p_token and used_at is null and expires_at > now();
  if not found then return null; end if;
  select name into un from public.ido_user where id = tk.user_id;
  select jsonb_agg(jsonb_build_object('code', code, 'label', label, 'version', version, 'body', replace(body, '{氏名}', coalesce(un, ''))) order by sort)
    into ds from public.ido_doc_type where code = any(tk.docs);
  return jsonb_build_object('name', un, 'explainer', tk.explainer, 'expires_at', tk.expires_at, 'docs', coalesce(ds, '[]'::jsonb));
end $$;
revoke all on function public.ido_doc_get(text) from public, anon;
grant execute on function public.ido_doc_get(text) to anon, authenticated;

create or replace function public.ido_doc_submit(
  p_token text, p_docs text[], p_method text,
  p_agent_name text default null, p_agent_relation text default null,
  p_reason text default null, p_signature text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare tk public.ido_doc_token; c text; ver text;
begin
  select * into tk from public.ido_doc_token where token = p_token and used_at is null and expires_at > now() for update;
  if not found then raise exception 'リンクが無効または期限切れです'; end if;
  foreach c in array p_docs loop
    if not (c = any(tk.docs)) then continue; end if;
    select version into ver from public.ido_doc_type where code = c;
    insert into public.ido_doc_log(user_id, doc_code, version, method, agent_name, agent_relation, reason, signature, explainer, signed_on)
    values (tk.user_id, c, coalesce(ver, 'R8.12'), p_method, p_agent_name, p_agent_relation, p_reason, p_signature, tk.explainer, (now() at time zone 'Asia/Tokyo')::date);
    if c = 'keiyaku' and p_method in ('本人', 'ご家族') then
      update public.ido_user set contract_start = coalesce(contract_start, (now() at time zone 'Asia/Tokyo')::date), updated_at = now() where id = tk.user_id;
    end if;
  end loop;
  update public.ido_doc_token set used_at = now() where token = p_token;
end $$;
revoke all on function public.ido_doc_submit(text, text[], text, text, text, text, text) from public, anon;
grant execute on function public.ido_doc_submit(text, text[], text, text, text, text, text) to anon, authenticated;
