// レオ実費の Square 入金を取り込む（読み取りだけ。支払いリンクは作らない）。
// 呼べるのは leo_jg_staff（児発管・管理者・事務・請求担当・会長）、または service_role。一意に結び付けられた完了分だけ leo_jippi.paid_at を入れる。
import { CORS, authUser, env, json, safeEqual, serviceSelect, serviceUpdate, userRpc } from "../_shared/http.ts";
import { matchJippiPayment, parseJippiPaymentNote, parseJippiOrderLabel, type JippiRow } from "../_shared/jippi_pay.ts";
import { hostedCheckoutUrl, squareApiBase, SQUARE_VERSION } from "../_shared/square.ts";

const YM = /^\d{4}-(0[1-9]|1[0-2])$/;
const ORDER_ID = /^[A-Za-z0-9]+$/;
const COLS = "ym,child,lunch,snack,burden,adjust_yen,pay_link,pay_link_amount,paid_at,square_payment_link_id,square_order_id,square_payment_id";

async function squareGet(path: string) {
  const token = env("SQUARE_ACCESS_TOKEN");
  const base = squareApiBase(env("SQUARE_ENVIRONMENT"));
  if (!token || !base) return { ok: false, status: 0, body: null as Record<string, unknown> | null };
  const r = await fetch(base + path, {
    headers: { Authorization: "Bearer " + token, "Square-Version": SQUARE_VERSION },
    signal: AbortSignal.timeout(20000),
  });
  const text = await r.text();
  let body: Record<string, unknown> | null = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  return { ok: r.ok, status: r.status, body };
}

async function squarePages(path: string, listKey: string, cursorKey = "cursor") {
  const out: unknown[] = [];
  let cursor = "";
  for (let i = 0; i < 20; i++) {
    const sep = path.includes("?") ? "&" : "?";
    const page = path + (cursor ? sep + "cursor=" + encodeURIComponent(cursor) : "");
    const got = await squareGet(page);
    if (!got.ok || !got.body) return { ok: false, status: got.status, items: out };
    const list = got.body[listKey];
    if (Array.isArray(list)) out.push(...list);
    cursor = typeof got.body[cursorKey] === "string" ? String(got.body[cursorKey]) : "";
    if (!cursor) return { ok: true, status: got.status, items: out };
  }
  return { ok: true, status: 200, items: out };
}

function asRow(v: unknown): JippiRow | null {
  if (!v || typeof v !== "object") return null;
  const r = v as JippiRow;
  if (typeof r.ym !== "string" || typeof r.child !== "string") return null;
  return r;
}

function moneyAmount(v: unknown) {
  if (!v || typeof v !== "object") return null;
  const n = (v as { amount?: unknown }).amount;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const service = env("SUPABASE_SERVICE_ROLE_KEY");
  const asService = !!service && safeEqual(req.headers.get("Authorization") || "", "Bearer " + service);
  if (!asService) {
    const user = await authUser(req);
    if (!user?.id) return json({ error: "ログインしてください" }, 401);
    const gate = await userRpc(req, "leo_jg_staff", {});
    if (!gate.ok) return json({ error: "権限を確認できません" }, 403);
    if (gate.body !== true) return json({ error: "児発管・管理者・事務・請求担当だけが使えます" }, 403);
  }
  if (!env("SQUARE_ACCESS_TOKEN") || !squareApiBase(env("SQUARE_ENVIRONMENT"))) {
    return json({ error: "決済の接続が未設定です（SQUARE_ACCESS_TOKEN / SQUARE_ENVIRONMENT）" }, 501);
  }

  let raw: unknown = {};
  try { raw = await req.json(); } catch { raw = {}; }
  const body = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as { ym?: unknown } : {};
  const ym = typeof body.ym === "string" ? body.ym : "";
  if (ym && !YM.test(ym)) return json({ error: "月は 2026-09 の形で指定してください" }, 400);

  const path = ym
    ? "leo_jippi?ym=eq." + ym + "&select=" + COLS + "&order=child"
    : "leo_jippi?select=" + COLS + "&order=ym,child";
  const rows = (await serviceSelect(path)).map(asRow).filter((r): r is JippiRow => !!r);
  if (!rows.length) return json({ updated: 0, linked: 0, already: 0, unpaid: 0, ambiguous: 0, unmatched: 0, results: [] });

  let linked = 0;
  const links = await squarePages("/v2/online-checkout/payment-links?limit=100", "payment_links");
  if (links.ok) {
    const byUrl = new Map<string, { id?: string; order_id?: string }>();
    for (const item of links.items) {
      if (!item || typeof item !== "object") continue;
      const pl = item as { id?: string; order_id?: string; url?: string };
      const url = hostedCheckoutUrl(pl.url);
      if (url) byUrl.set(url, pl);
    }
    for (const r of rows) {
      const url = hostedCheckoutUrl(r.pay_link);
      const pl = url ? byUrl.get(url) : undefined;
      if (!pl) continue;
      const patch: Record<string, string> = {};
      if (pl.id && ORDER_ID.test(pl.id) && r.square_payment_link_id !== pl.id) patch.square_payment_link_id = pl.id;
      if (pl.order_id && ORDER_ID.test(pl.order_id) && r.square_order_id !== pl.order_id) patch.square_order_id = pl.order_id;
      if (!Object.keys(patch).length) continue;
      const upd = await serviceUpdate("leo_jippi?ym=eq." + r.ym + "&child=eq." + encodeURIComponent(r.child), patch);
      if (upd.ok) {
        Object.assign(r, patch);
        linked++;
      }
    }
  }

  const months = [...new Set(rows.map((r) => r.ym))].sort();
  const begin = (ym || months[0] || "2026-10") + "-01T00:00:00+09:00";
  const end = new Date(Date.now() + 86400000).toISOString();
  const pays = await squarePages(
    "/v2/payments?begin_time=" + encodeURIComponent(begin) + "&end_time=" + encodeURIComponent(end) + "&limit=100",
    "payments",
  );
  if (!pays.ok) return json({ error: "Squareの支払いを読めませんでした" }, 502);

  const orderNames = new Map<string, string>();
  const completed = pays.items.filter((item) => {
    if (!item || typeof item !== "object") return false;
    const p = item as { status?: string };
    return p.status === "COMPLETED";
  }) as Record<string, unknown>[];

  for (const p of completed) {
    const noteYm = parseJippiPaymentNote(p.note);
    const orderId = typeof p.order_id === "string" ? p.order_id : "";
    if (noteYm && orderId && ORDER_ID.test(orderId) && !orderNames.has(orderId)) {
      const got = await squareGet("/v2/orders/" + encodeURIComponent(orderId));
      const order = got.body && got.body.order as { line_items?: { name?: string }[] } | undefined;
      const name = order && order.line_items && order.line_items[0] && order.line_items[0].name;
      const child = parseJippiOrderLabel(name, noteYm);
      if (child) orderNames.set(orderId, child);
    }
  }

  let updated = 0, already = 0, ambiguous = 0, unmatched = 0;
  const results: { child: string; ym: string; action: string; amount?: number }[] = [];
  const used = new Set<string>();

  for (const p of completed) {
    const amount = moneyAmount(p.amount_money);
    if (amount == null) continue;
    const payYm = parseJippiPaymentNote(p.note);
    const orderId = typeof p.order_id === "string" ? p.order_id : null;
    const paymentId = typeof p.id === "string" ? p.id : null;
    const paidAt = typeof p.updated_at === "string" ? p.updated_at : typeof p.created_at === "string" ? p.created_at : new Date().toISOString();
    const m = matchJippiPayment(rows, {
      ym: payYm,
      amount,
      orderId,
      paymentLinkId: null,
      squarePaymentId: paymentId,
      paidAt,
      labelChild: orderId ? orderNames.get(orderId) || null : null,
    });
    if (!m.ok) {
      if (m.reason === "ambiguous" || m.reason === "conflict") {
        ambiguous++;
        results.push({ child: "", ym: payYm || "", action: m.reason, amount });
      } else if (payYm) {
        unmatched++;
      }
      continue;
    }
    if (m.reason === "already") {
      already++;
      results.push({ child: m.child, ym: m.ym, action: "already", amount });
      continue;
    }
    const key = m.ym + "\t" + m.child;
    if (used.has(key)) { ambiguous++; results.push({ child: m.child, ym: m.ym, action: "ambiguous", amount }); continue; }
    const patch: Record<string, string> = {
      paid_at: paidAt,
      paid_note: "Square入金を自動反映",
    };
    if (paymentId && ORDER_ID.test(paymentId)) patch.square_payment_id = paymentId;
    if (orderId && ORDER_ID.test(orderId)) patch.square_order_id = orderId;
    const upd = await serviceUpdate(
      "leo_jippi?ym=eq." + m.ym + "&child=eq." + encodeURIComponent(m.child) + "&paid_at=is.null",
      patch,
    );
    if (!upd.ok) { unmatched++; continue; }
    const saved = await upd.json();
    if (!Array.isArray(saved) || !saved.length) { already++; results.push({ child: m.child, ym: m.ym, action: "already", amount }); continue; }
    used.add(key);
    const row = rows.find((r) => r.ym === m.ym && r.child === m.child);
    if (row) Object.assign(row, patch);
    updated++;
    results.push({ child: m.child, ym: m.ym, action: "paid", amount });
  }

  const unpaid = rows.filter((r) => {
    const amt = Number(r.pay_link_amount || 0);
    return !r.paid_at && (amt > 0 || !!r.pay_link);
  }).map((r) => ({ child: r.child, ym: r.ym, action: "unpaid" as const, amount: Number(r.pay_link_amount || 0) }));

  return json({
    updated,
    linked,
    already,
    unpaid: unpaid.length,
    ambiguous,
    unmatched,
    results: results.concat(unpaid),
  });
});
