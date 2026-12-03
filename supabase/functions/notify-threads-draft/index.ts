// レオ「Threads・インスタ・Googleマップ下書き作成」ボタン: 保護者LINEの下書きが書き終わったことを Grok Bot の webhook ルーチンへ知らせる。
// 送り先は2つ: (1) レオThreads（Threads下書き） (2) 星心会SNS（Instagram・Googleマップ下書き）。片方が失敗しても、もう片方には送る。
// ログイン JWT を検証し、my_office()='レオ' または can_manage() の人だけ通す。anon キーでは通せない。
// (1) の秘密は Function secret THREADS_DRAFT_WEBHOOK_SECRET、無ければ private_config の threads_draft_webhook_secret。
// (2) の秘密は Function secret SNS_DRAFT_WEBHOOK_SECRET、無ければ private_config の sns_draft_webhook_secret。URL も同様（sns_draft_webhook_url）。
// ブラウザには出さない。送るのは source/event/date/office だけ。児童名などの個人情報は送らない。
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

async function privateConfig(k: string) {
  const srk = env("SUPABASE_SERVICE_ROLE_KEY");
  try {
    const r = await fetch(env("SUPABASE_URL") + "/rest/v1/private_config?k=eq." + encodeURIComponent(k) + "&select=v", {
      headers: { apikey: srk, Authorization: "Bearer " + srk },
    });
    return r.ok ? ((await r.json())?.[0]?.v || "") : "";
  } catch (_) {
    return "";
  }
}

const THREADS_WEBHOOK_DEFAULT = "https://api2.cursor.sh/automations/webhook/8aeedb61-3717-50cb-a803-c853354fb3da";
const SNS_WEBHOOK_DEFAULT = "https://api2.cursor.sh/automations/webhook/5c41bb4f-a5cb-59f1-a770-db21219583f5";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MIN_GAP_MS = 5000;
const last = new Map<string, number>();

const todayJst = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });

async function post(name: string, url: string, secret: string, body: string) {
  if (!url || !secret) return { name, ok: false, status: 0, reason: "not_configured" };
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(url, {
      method: "POST",
      signal: ctl.signal,
      headers: { Authorization: "Bearer " + secret, "Content-Type": "application/json" },
      body,
    });
    if (!r.ok) console.error("notify-threads-draft webhook status", name, r.status);
    return { name, ok: r.ok, status: r.status };
  } catch (_) {
    console.error("notify-threads-draft webhook error", name);
    return { name, ok: false, status: 0, reason: "network" };
  } finally {
    clearTimeout(to);
  }
}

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

  const [threadsSecret, snsSecret, snsUrlCfg] = await Promise.all([
    env("THREADS_DRAFT_WEBHOOK_SECRET") ? Promise.resolve(env("THREADS_DRAFT_WEBHOOK_SECRET")) : privateConfig("threads_draft_webhook_secret"),
    env("SNS_DRAFT_WEBHOOK_SECRET") ? Promise.resolve(env("SNS_DRAFT_WEBHOOK_SECRET")) : privateConfig("sns_draft_webhook_secret"),
    env("SNS_DRAFT_WEBHOOK_URL") ? Promise.resolve(env("SNS_DRAFT_WEBHOOK_URL")) : privateConfig("sns_draft_webhook_url"),
  ]);
  if (!threadsSecret && !snsSecret) return json({ error: "送信の準備ができていません" }, 501);

  let date = todayJst();
  try {
    const b = await req.json();
    if (b && typeof b.date === "string" && DATE_RE.test(b.date)) date = b.date;
  } catch (_) { /* 本文なしは今日（JST） */ }

  const now = Date.now();
  if (now - (last.get(user.id) ?? 0) < MIN_GAP_MS) return json({ error: "少し待ってからもう一度押してください" }, 429);
  last.set(user.id, now);

  const body = JSON.stringify({ source: "portal", event: "threads_draft_request", date, office: "leo" });
  const [threads, sns] = await Promise.all([
    post("threads", env("THREADS_DRAFT_WEBHOOK_URL") || THREADS_WEBHOOK_DEFAULT, threadsSecret, body),
    post("sns", snsUrlCfg || SNS_WEBHOOK_DEFAULT, snsSecret, body),
  ]);

  const results = { threads: threads.ok, instagram_googlemaps: sns.ok };
  if (!threads.ok && !sns.ok) {
    return json({ error: "送信できませんでした。しばらくしてからもう一度押してください", results }, 502);
  }
  const failed = [!threads.ok ? "Threads" : "", !sns.ok ? "インスタ・Googleマップ" : ""].filter(Boolean);
  return json({ ok: true, date, results, warning: failed.length ? failed.join("・") + "だけ送れませんでした。もう一度押してください" : undefined });
});
