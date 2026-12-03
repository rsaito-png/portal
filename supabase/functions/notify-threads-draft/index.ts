// レオ「Threads下書き作成」ボタン: 保護者LINEの下書きが書き終わったことを Grok Bot の webhook ルーチンへ知らせる。
// ログイン JWT を検証し、my_office()='レオ' または can_manage() の人だけ通す。anon キーでは通せない。
// webhook の秘密は Function secret THREADS_DRAFT_WEBHOOK_SECRET、無ければ private_config の threads_draft_webhook_secret。ブラウザには出さない。
// 送るのは source/event/date/office だけ。児童名などの個人情報は送らない。
// verify_jwt は既定の true（config.toml に節を足さない）。単体で動くよう共有ファイルには頼らない。

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const env = (name: string) => Deno.env.get(name) ?? "";

async function authUser(req: Request) {
  const r = await fetch(env("SUPABASE_URL") + "/auth/v1/user", {
    headers: { apikey: env("SUPABASE_ANON_KEY"), Authorization: req.headers.get("Authorization") ?? "" },
  });
  if (!r.ok) return null;
  return await r.json();
}

async function userRpc(req: Request, fn: string) {
  const r = await fetch(env("SUPABASE_URL") + "/rest/v1/rpc/" + fn, {
    method: "POST",
    headers: {
      apikey: env("SUPABASE_ANON_KEY"),
      Authorization: req.headers.get("Authorization") ?? "",
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  const text = await r.text();
  return { ok: r.ok, body: text ? JSON.parse(text) : null };
}

const WEBHOOK_DEFAULT = "https://api2.cursor.sh/automations/webhook/8aeedb61-3717-50cb-a803-c853354fb3da";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MIN_GAP_MS = 5000;
const last = new Map<string, number>();

const todayJst = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POSTで送ってください" }, 405);
  if (!/^Bearer\s+\S+/.test(req.headers.get("Authorization") || "")) return json({ error: "ログインが必要です" }, 401);

  const user = await authUser(req);
  if (!user?.id) return json({ error: "ログインが必要です" }, 401);

  let office: unknown, manage: unknown;
  try {
    [office, manage] = await Promise.all([
      userRpc(req, "my_office").then((r) => (r.ok ? r.body : null)),
      userRpc(req, "can_manage").then((r) => (r.ok ? r.body : null)),
    ]);
  } catch (_) {
    return json({ error: "権限を確認できませんでした。もう一度押してください" }, 503);
  }
  if (office !== "レオ" && manage !== true) return json({ error: "この操作の権限がありません" }, 403);

  let secret = env("THREADS_DRAFT_WEBHOOK_SECRET");
  if (!secret) {
    const srk = env("SUPABASE_SERVICE_ROLE_KEY");
    const r = await fetch(env("SUPABASE_URL") + "/rest/v1/private_config?k=eq.threads_draft_webhook_secret&select=v", {
      headers: { apikey: srk, Authorization: "Bearer " + srk },
    });
    secret = r.ok ? ((await r.json())?.[0]?.v || "") : "";
  }
  if (!secret) return json({ error: "送信の準備ができていません" }, 501);

  let date = todayJst();
  try {
    const b = await req.json();
    if (b && typeof b.date === "string" && DATE_RE.test(b.date)) date = b.date;
  } catch (_) { /* 本文なしは今日（JST） */ }

  const now = Date.now();
  if (now - (last.get(user.id) ?? 0) < MIN_GAP_MS) return json({ error: "少し待ってからもう一度押してください" }, 429);
  last.set(user.id, now);

  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(env("THREADS_DRAFT_WEBHOOK_URL") || WEBHOOK_DEFAULT, {
      method: "POST",
      signal: ctl.signal,
      headers: { Authorization: "Bearer " + secret, "Content-Type": "application/json" },
      body: JSON.stringify({ source: "portal", event: "threads_draft_request", date, office: "leo" }),
    });
    if (!r.ok) {
      console.error("notify-threads-draft webhook status", r.status);
      return json({ error: "送信できませんでした。しばらくしてからもう一度押してください", status: r.status }, 502);
    }
    return json({ ok: true, date });
  } catch (_) {
    return json({ error: "送信できませんでした。しばらくしてからもう一度押してください" }, 502);
  } finally {
    clearTimeout(to);
  }
});
