-- 金斗雲 署名の証拠を画面に出すためのビューと制約（2026-12-08）
-- 訪問記録：署名の証拠の種類
create or replace view kin_visit_sign_state with (security_invoker = true) as
select v.id, v.user_id, v.visit_date, v.sign_status,
  case when v.sign_status <> '署名済み' then 'unsigned'
    when v.signature_url like 'kin_sign_log:%' and exists (select 1 from kin_sign_log s where 'kin_sign_log:' || s.id = v.signature_url and s.signature is not null) then 'signed_image'
    when v.signature_png is not null then 'signed_image'
    when v.signature_url like 'https://drive.google.com/%' then 'signed_legacy'
    when v.signer_kind = '署名困難' then 'signed_unable'
    else 'signed_no_evidence' end as sign_state
from kin_visit v;
-- 契約書ログ：署名画像の有無だけ（署名本体は返さない）
create or replace view kin_doc_log_state with (security_invoker = true) as
select id, user_id, doc_code, method, agent_name, agent_relation, reason, signed_on, signed_at, memo, (signature is not null) as has_sig
from kin_doc_log;
-- 計画の同意：メモ欄と署名の有無
alter table kin_consent add column if not exists memo text;
alter table kin_consent drop constraint if exists kin_consent_via_check;
alter table kin_consent add constraint kin_consent_via_check check (via in ('リンク','紙'));
update kin_consent set via = '紙', memo = explained_by_name, explained_by_name = null where id = 1 and explained_by_name like '紙で署名済み%';
create or replace view kin_consent_state with (security_invoker = true) as
select id, user_name, version, consented_at, writer, proxy_name, proxy_relation, explained_by_name, via, memo, (signature is not null) as has_sig
from kin_consent;
-- 署名済みには証拠（画像・旧取込のリンク・署名困難）を必須にする
alter table kin_visit add constraint kin_visit_sign_evidence
  check (sign_status <> '署名済み' or signature_url is not null or signature_png is not null or signer_kind = '署名困難');
revoke all on kin_visit_sign_state, kin_doc_log_state, kin_consent_state from anon;
grant select on kin_visit_sign_state, kin_doc_log_state, kin_consent_state to authenticated;
