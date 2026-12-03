-- レオ 上限管理の一覧（#leo/jogan_list）
-- 児童ごとに「上限管理はどこがやっているか」を置く。受付所（leo_jg_*）や金額入力（leo_jogan_*）とは別。
-- パターン: A＝レオが管理（他社から総費用を集めて結果票を返す）
--           B＝他社が管理（レオの総費用だけ一覧表で送り、結果票を待つ）
--           none＝管理なし（無償化・他事業所なし など）
--           unknown＝要確認（推測で埋めない）
-- 再実行できる。すでに入っている行は上書きしない（手で直した内容を残す）。

create table if not exists public.leo_jg_kanri (
  child text primary key check (char_length(child) between 1 and 100),
  pattern text not null check (pattern in ('A', 'B', 'none', 'unknown')),
  kanri_office_name text check (kanri_office_name is null or char_length(kanri_office_name) between 1 and 200),
  kanri_office_no text check (kanri_office_no is null or kanri_office_no ~ '^\d{10}$'),
  other_offices text check (other_offices is null or char_length(other_offices) <= 500),
  partner_email text check (partner_email is null or char_length(partner_email) <= 300),
  note text check (note is null or char_length(note) <= 1000),
  active boolean not null default true,
  sort_no int not null default 0,
  updated_by uuid,
  updated_at timestamptz not null default now()
);

create table if not exists public.leo_jg_kanri_month (
  ym text not null check (ym ~ '^\d{4}-\d{2}$'),
  child text not null references public.leo_jg_kanri (child) on update cascade on delete cascade,
  result_kind int check (result_kind is null or result_kind in (1, 2, 3)),
  status text check (status is null or char_length(status) <= 300),
  note text check (note is null or char_length(note) <= 1000),
  updated_by uuid,
  updated_at timestamptz not null default now(),
  primary key (ym, child)
);

alter table public.leo_jg_kanri enable row level security;
alter table public.leo_jg_kanri_month enable row level security;
drop policy if exists leo_jg_kanri_all on public.leo_jg_kanri;
create policy leo_jg_kanri_all on public.leo_jg_kanri for all to authenticated
  using (public.can_manage()) with check (public.can_manage());
drop policy if exists leo_jg_kanri_month_all on public.leo_jg_kanri_month;
create policy leo_jg_kanri_month_all on public.leo_jg_kanri_month for all to authenticated
  using (public.can_manage()) with check (public.can_manage());

revoke all on public.leo_jg_kanri from anon;
revoke all on public.leo_jg_kanri_month from anon;
grant select, insert, update, delete on public.leo_jg_kanri to authenticated;
grant select, insert, update, delete on public.leo_jg_kanri_month to authenticated;

create or replace function public.leo_jg_kanri_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;
  return new;
end $$;

drop trigger if exists leo_jg_kanri_touch on public.leo_jg_kanri;
create trigger leo_jg_kanri_touch
  before insert or update on public.leo_jg_kanri
  for each row execute function public.leo_jg_kanri_touch();
drop trigger if exists leo_jg_kanri_month_touch on public.leo_jg_kanri_month;
create trigger leo_jg_kanri_month_touch
  before insert or update on public.leo_jg_kanri_month
  for each row execute function public.leo_jg_kanri_touch();

-- 2026-12 時点の在籍児童。管理先が分かっている行だけ確定値を入れる。番号は先方書類または受付所マスタ。
insert into public.leo_jg_kanri
  (sort_no, child, pattern, kanri_office_name, kanri_office_no, other_offices, partner_email, note)
values
  (1,  '山根 一輝', 'A', 'レオ', '2450201047',
      'ここから未来へ四日市校（2450201161）、あけぼの学園（2450200022）',
      'yokkaichi@kokomira.biz',
      'あけぼのは10月・8月に利用あり。受付所の主番号は2450200049、先方書類は2450200022。'),
  (2,  '日置 大智', 'A', 'レオ', '2450201047',
      'あけぼの学園（2450200022）、わかば四日市いくわ（2450200304）',
      null,
      '相手メール：akebonogakuen@city.yokkaichi.mie.jp ／ wakabaikuwa@yahoo.co.jp。あけぼのの先方書類番号は2450200022。'),
  (3,  '裏川 遥大', 'A', 'レオ', '2450201047',
      'さくら四日市（2450200957）、ウィズ・ユー大矢知（2450201252）',
      null,
      '台帳・11月まとめどおりさくら四日市とウィズ・ユー大矢知。受付所マスタにはあけぼのも紐づいているが、根拠が薄いので一覧には載せていない。'),
  (4,  '西山 琴', 'A', 'レオ', '2450201047',
      'みんトモ（2450201237）、ひまわりキッズ（訪問・2ヶ月に一回）',
      'himawarikids@siencenter.sakura.ne.jp',
      'ひまわりキッズの事業所番号は未確認。'),
  (5,  '市川 碧音', 'B', 'あけぼの学園', '2450200022',
      'あけぼの学園（2450200022）',
      'akebonogakuen@city.yokkaichi.mie.jp',
      '先方書類の事業所番号は2450200022（受付所マスタの主番号は2450200049）。'),
  (6,  '谷口 惺太朗', 'B', 'あいぷろ', '2450200171',
      'あいぷろ（2450200171）',
      'i-project@sf.commufa.jp',
      null),
  (7,  '平山 悠翔', 'B', 'さくら四日市', '2450200957',
      'さくら四日市（2450200957）',
      'sakurayokkaichi@gmail.com',
      '2026-11 結果票を受領。連絡先は今村さん。'),
  (8,  '増田 匠杜', 'B', 'キディあかつき', null,
      'キディあかつき（Kiddy四日市あかつき）',
      'kiddyakatsuki@gmail.com',
      '受給者証の記載は「Kiddy四日市あかつき」。事業所番号は未確認。受給者証の有効期限は2026-10-06。'),
  (9,  '山本 蒼悟', 'none', null, null, null, null, '他事業所の利用なし。上限管理は不要。'),
  (10, '加藤 湊', 'none', null, null, null, null, '無償化のため上限管理は不要。'),
  (11, '中村 亮仁', 'none', null, null, null, null, '台帳は上限管理不要（無償化と記載）。児童マスタの無償化フラグは未設定。'),
  (12, '湯上 奏輔', 'none', null, null, null, null, '台帳は上限管理不要（無償化と記載）。児童マスタの無償化フラグは未設定。'),
  (13, '下宮 蒼偉', 'none', null, null, null, null, '台帳は上限管理不要（無償化と記載）。児童マスタの無償化フラグは未設定。'),
  (14, '山下 透和', 'none', null, null, null, null, '台帳は上限管理不要（無償化と記載）。児童マスタの無償化フラグは未設定。'),
  (15, '伊藤 清正', 'none', null, null, null, null, '台帳はR8.3退所・上限管理不要。ポータルは在籍のまま（負担上限0）。')
on conflict (child) do nothing;

-- 2026年11月時点で分かっている状況（手入力分。受付所の集まり具合は画面側でも足す）
insert into public.leo_jg_kanri_month (ym, child, result_kind, status, note)
values
  ('2026-11', '山根 一輝', 1, 'ココミラ分は到着。あけぼの未着', '見込みの結果票あり（結果1）。あけぼのが届けば作り直す。'),
  ('2026-11', '日置 大智', null, 'わかば分は到着。あけぼの未着', 'レオの1割が上限を超えている。あけぼのが届いてから結果票を作る。'),
  ('2026-11', '裏川 遥大', null, 'さくら分は到着。ウィズユー未着', '合算見込みは上限超え。ウィズユーが届いてから結果票を作る。'),
  ('2026-11', '西山 琴', null, '他事業所の一覧未着', 'みんトモ・ひまわりキッズの待ち。'),
  ('2026-11', '市川 碧音', null, '一覧表作成済（結果票は先方待ち）', null),
  ('2026-11', '谷口 惺太朗', null, '一覧表作成済（結果票は先方待ち）', null),
  ('2026-11', '平山 悠翔', 2, '結果票受領（管理結果【2】）', 'さくら四日市から受領。合算2,400円で上限内、調整なし。レオ負担額1,273円。'),
  ('2026-11', '増田 匠杜', null, '11月はレオの利用なし', '請求対象外。')
on conflict (ym, child) do nothing;
