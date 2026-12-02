// supabase/staff_todo_auto_done.sql の動作確認（PGlite＝Postgres。架空のデータだけ。本番にはつながない）
// 実行: cd tools && npm i @electric-sql/pglite && node staff_todo_auto_done_sql_test.mjs
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const db = new PGlite();
const root = new URL('..', import.meta.url).pathname;
let bad = 0;
const eq = (name, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) console.log('ok', name); else { bad++; console.log('NG', name, JSON.stringify(a), '!=', JSON.stringify(b)); } };
await db.exec(`
do $$ begin create role anon nologin; create role authenticated nologin; exception when duplicate_object then null; end $$;
create table public.staff_todo (id bigint generated always as identity primary key, assignee uuid, title text, status text default 'open', note text, source_key text, created_at timestamptz default now(), updated_at timestamptz default now());
create table public.leo_confirm_links (token text primary key, child text, month text, line_sent_at timestamptz);
create table public.leo_confirmations (id bigint generated always as identity primary key, token text, submitted_at timestamptz default now());
create table public.leo_jisseki (day date, child text);
create table public.leo_nikki (day date, child text, kind text);
create table public.leo_jippi (ym text, child text, lunch int default 0, snack int default 0, burden int default 0, adjust_yen int default 0, sent boolean default false, paid_at timestamptz, primary key (ym, child));
create table public.ht_records (id bigint generated always as identity primary key, training_id text, staff_id text, passed text, taken_at timestamptz default now());
create table public.staff_docs (id bigint generated always as identity primary key, doc_type text, status text default 'issued');
create table public.banto_msg (id bigint generated always as identity primary key, staff_seen boolean default false);
`);
await db.exec(fs.readFileSync(root + 'supabase/staff_todo_auto_done.sql', 'utf8'));
await db.exec(fs.readFileSync(root + 'supabase/staff_todo_auto_done.sql', 'utf8')); // 再実行できる
const st = async k => (await db.query(`select status, note from public.staff_todo where source_key=$1`, [k])).rows[0];
const todo = k => db.query(`insert into public.staff_todo (title, source_key) values ('t', $1)`, [k]);

// 実績確認
await todo('leo:close:2026-11:kakunin');
await db.exec(`insert into public.leo_jisseki values ('2026-11-04','児童A'),('2026-11-05','児童B');
  insert into public.leo_nikki values ('2026-11-06','児童C','利用');
  insert into public.leo_confirm_links values ('ta','児童A','2026-11',null),('tb','児童B','2026-11',null);`);
await db.exec(`update public.leo_confirm_links set line_sent_at = now() where token='ta'`);
eq('1人だけ送った → まだ', (await st('leo:close:2026-11:kakunin')).status, 'open');
await db.exec(`update public.leo_confirm_links set line_sent_at = now() where token='tb'`);
eq('児童Cにリンクがない → まだ', (await st('leo:close:2026-11:kakunin')).status, 'open');
await db.exec(`insert into public.leo_confirm_links values ('tc','児童C','2026-11',null)`);
await db.exec(`insert into public.leo_confirmations (token) values ('tc')`);
const k = await st('leo:close:2026-11:kakunin');
eq('ぜんぶ送った／確認済み → 済', k.status, 'done');
eq('note に自動の印', /自動で済（\d+\/\d+ \d\d:\d\d）：11月分の実績確認がぜんぶ/.test(k.note), true);
// 「もどす」した依頼は触らない
await db.exec(`update public.staff_todo set status='open', note='【手動に戻した】' where source_key='leo:close:2026-11:kakunin'`);
await db.exec(`update public.leo_confirm_links set line_sent_at = now() where token='ta'`);
eq('もどした依頼は触らない', (await st('leo:close:2026-11:kakunin')).status, 'open');

// 実費請求
await todo('leo:close:2026-11:jippi');
await db.exec(`insert into public.leo_jippi (ym, child, lunch, snack) values ('2026-11','児童A',600,100),('2026-11','児童B',300,0),('2026-11','児童C',0,0)`);
await db.exec(`update public.leo_jippi set sent = true where child='児童A'`);
eq('実費 1人まだ', (await st('leo:close:2026-11:jippi')).status, 'open');
await db.exec(`update public.leo_jippi set paid_at = now() where child='児童B'`);
eq('実費 金額のある子ぜんぶ → 済', (await st('leo:close:2026-11:jippi')).status, 'done');

// 研修
await todo('ht:T01:S0001'); await todo('ht:T01:S0002');
await db.exec(`insert into public.ht_records (training_id, staff_id, passed) values ('T01','S0001','不合格')`);
eq('不合格では済にしない', (await st('ht:T01:S0001')).status, 'open');
await db.exec(`insert into public.ht_records (training_id, staff_id, passed) values ('T01','S0001','合格')`);
eq('合格 → 済', (await st('ht:T01:S0001')).status, 'done');
eq('別の人は触らない', (await st('ht:T01:S0002')).status, 'open');
await db.exec(`update public.staff_todo set created_at = now() + interval '1 day' where source_key='ht:T01:S0002'`);
await db.exec(`insert into public.ht_records (training_id, staff_id, passed) values ('T01','S0002','合格')`);
eq('依頼より前の記録は数えない', (await st('ht:T01:S0002')).status, 'open');

// 署名・番頭
await db.exec(`insert into public.staff_docs (doc_type) values ('labor_contract')`); await todo('esign:labor_contract:1');
await db.exec(`update public.staff_docs set status='signed' where id=1`);
eq('署名 → 済', (await st('esign:labor_contract:1')).status, 'done');
await db.exec(`insert into public.banto_msg default values`); await todo('banto:msg:1'); await todo('banto:chair:1');
await db.exec(`update public.banto_msg set staff_seen = true where id=1`);
eq('返事を読んだ → 済', [(await st('banto:msg:1')).status, (await st('banto:chair:1')).status], ['done', 'done']);

// 手動の依頼は触らない
await todo('freeway:staff-info:x');
eq('手動の依頼', (await st('freeway:staff-info:x')).status, 'open');
console.log(bad ? `NG ${bad}` : 'staff_todo_auto_done_sql_test ok');
process.exit(bad ? 1 : 0);
