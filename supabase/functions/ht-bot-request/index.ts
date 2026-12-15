// 法定研修「Grok Botに頼む」：ログイン中の JWT で呼ぶ。頼める人（public.ht_bot_can_ask()：全事業所の管理者＋ht_bot_allowed）だけ通す。
// 依頼を ht_bot_requests に service_role で入れ（via='edge'）、Grok Bot のルーチンへ Webhook を送る。
// シークレット: BOT_WEBHOOK_SECRET（Supabase secrets）。未設定なら行だけ保存して status='送信待ち'。値はログ・応答に出さない。
// verify_jwt は既定の true（config.toml に節を足さない）。anon キーは関数の中で 401。
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const MAX = 2000;
const HOOK = "https://api2.cursor.sh/automations/webhook/3616a604-7342-56e7-beb5-f907a0bc5804";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POSTで送ってください" }, 405);
  const auth = req.headers.get("Authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  if (!token) return json({ error: "ログインが必要です" }, 401);

  const base = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const db = createClient(base, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  const { data: u, error: ue } = await db.auth.getUser(token);
  if (ue || !u?.user?.id || !u.user.email) return json({ error: "ログインが必要です" }, 401);

  // 頼めるかは DB の関数で決める（本人の JWT で呼ぶ）
  const userDb = createClient(base, anon, { auth: { persistSession: false }, global: { headers: { Authorization: "Bearer " + token } } });
  const { data: can, error: ce } = await userDb.rpc("ht_bot_can_ask");
  if (ce) return json({ error: "権限を確認できませんでした。もう一度押してください" }, 503);
  if (can !== true) return json({ error: "この欄は頼める人だけが使えます" }, 403);

  let body = "";
  try { const j = await req.json(); body = typeof j?.body === "string" ? j.body.trim() : ""; } catch (_) { return json({ error: "送られた内容を読めませんでした" }, 400); }
  if (!body) return json({ error: "頼みたいことを書いてください" }, 400);
  if (body.length > MAX) return json({ error: "2000文字以内にしてください" }, 400);

  const email = u.user.email.toLowerCase();
  const { data: st } = await db.from("ht_staff").select("name").ilike("email", email).limit(1);
  const name = st?.[0]?.name || email;

  const { data: row, error: ie } = await db.from("ht_bot_requests")
    .insert({ requester_email: email, request_text: body, requested_by: u.user.id, requester_name: name, via: "edge" })
    .select("id").single();
  if (ie || !row) { console.error("ht-bot-request insert", ie?.message); return json({ error: "保存できませんでした" }, 500); }

  const secret = Deno.env.get("BOT_WEBHOOK_SECRET") || "";
  let sent = false;
  if (secret) {
    try {
      const r = await fetch(HOOK, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + secret },
        body: JSON.stringify({ request_id: row.id, requester_name: name, body }),
        signal: AbortSignal.timeout(10000),
      });
      sent = r.ok;
      if (!r.ok) console.error("ht-bot-request webhook", r.status);
    } catch (e) { console.error("ht-bot-request webhook error", String(e).slice(0, 200)); }
  }
  if (!sent) await db.from("ht_bot_requests").update({ status: "送信待ち" }).eq("id", row.id);
  return json({ ok: true, id: row.id, status: sent ? "受付" : "送信待ち" });
});
