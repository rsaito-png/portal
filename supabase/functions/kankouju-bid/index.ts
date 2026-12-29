// 官公需：入札担当Botからの書き込み口。限定トークン（x-bid-token または Authorization: Bearer）で認証する。
// DB にはトークンの sha256 だけを持つ（kankouju_bot_tokens）。判定と履歴は public.kankouju_bot_write() が行う。
// verify_jwt は false（Bot はログイン JWT を持たない）。トークンの値はログ・応答に出さない。
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-bid-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function sha256hex(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, message: "POSTで送ってください" }, 405);
  let token = (req.headers.get("x-bid-token") || "").trim();
  if (!token) {
    const a = req.headers.get("Authorization") || "";
    const t = a.replace(/^Bearer\s+/i, "").trim();
    // 公開キー（JWT や sb_publishable_）はトークンではない
    if (t && !t.startsWith("eyJ") && !t.startsWith("sb_")) token = t;
  }
  if (!token || token.length < 20) return json({ ok: false, code: "unauthorized", message: "トークンがありません" }, 401);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch (_) { return json({ ok: false, message: "送られた内容を読めませんでした" }, 400); }
  if (!body || typeof body !== "object") return json({ ok: false, message: "送られた内容を読めませんでした" }, 400);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data, error } = await db.rpc("kankouju_bot_write", { p_hash: await sha256hex(token), p: body });
  if (error) { console.error("kankouju-bid", error.code); return json({ ok: false, message: "保存できませんでした" }, 500); }
  const code = (data as any)?.code;
  const status = code === "unauthorized" ? 401 : (data as any)?.ok ? 200 : 409;
  return json(data, status);
});
