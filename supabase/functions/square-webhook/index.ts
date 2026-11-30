// Square の payment.created / payment.updated を検証する。
// 1) pending の sct_payments（method=square、研修）を paid にする。
// 2) payment_note が「leo-jippi YYYY-MM」の完了は、一意に結び付けられるときだけ leo_jippi に paid_at を入れる。
// 署名: x-square-hmacsha256-signature。材料は SQUARE_WEBHOOK_NOTIFICATION_URL + 生ボディ。
// シークレット: SQUARE_WEBHOOK_SIGNATURE_KEY と SQUARE_WEBHOOK_NOTIFICATION_URL（ダッシュボードの購読URLと完全一致）。
// SQUARE_ENVIRONMENT は sandbox / production。ヘッダ square-environment と違う通知は入金にしない。
// verify_jwt は false（supabase/config.toml）。入金の正はここ。成功ページでは確定しない。
import { env, json, safeEqual, serviceInsert, serviceSelect, serviceUpdate } from "../_shared/http.ts";
import { matchJippiPayment, parseJippiPaymentNote, type JippiRow } from "../_shared/jippi_pay.ts";
import { squareDecision, squareSignature } from "../_shared/square.ts";

const ORDER_ID = /^[A-Za-z0-9]+$/;
const JIPPI_COLS = "ym,child,lunch,snack,burden,adjust_yen,pay_link,pay_link_amount,paid_at,square_payment_link_id,square_order_id,square_payment_id";

async function findPayment(orderId: string | null, paymentId: string | null) {
  const sel = "&select=id,status,amount_yen,method,square_order_id";
  if (orderId && ORDER_ID.test(orderId)) {
    const rows = await serviceSelect("sct_payments?square_order_id=eq." + encodeURIComponent(orderId) + sel);
    if (rows[0]) return rows[0];
  }
  if (paymentId) {
    const rows = await serviceSelect("sct_payments?id=eq." + paymentId + sel);
    if (rows[0]) return rows[0];
  }
  return null;
}

async function applyJippi(d: ReturnType<typeof squareDecision>) {
  const ym = parseJippiPaymentNote(d.paymentNote);
  if (!ym && !d.orderId) return "none";
  let rows: JippiRow[] = [];
  if (ym) {
    rows = await serviceSelect("leo_jippi?ym=eq." + ym + "&select=" + JIPPI_COLS);
  } else if (d.orderId && ORDER_ID.test(d.orderId)) {
    rows = await serviceSelect("leo_jippi?square_order_id=eq." + encodeURIComponent(d.orderId) + "&select=" + JIPPI_COLS);
  }
  const m = matchJippiPayment(rows, {
    ym,
    amount: Number(d.amount),
    orderId: d.orderId,
    paymentLinkId: null,
    squarePaymentId: d.squarePaymentId,
    paidAt: d.paidAt,
    labelChild: null,
  });
  if (!m.ok) return m.reason;
  if (m.reason === "already") return "already";
  const row: Record<string, string> = {
    paid_at: d.paidAt || new Date().toISOString(),
    paid_note: "Square入金を自動反映",
  };
  if (d.squarePaymentId && ORDER_ID.test(d.squarePaymentId)) row.square_payment_id = d.squarePaymentId;
  if (d.orderId && ORDER_ID.test(d.orderId)) row.square_order_id = d.orderId;
  const path = "leo_jippi?ym=eq." + m.ym + "&child=eq." + encodeURIComponent(m.child) + "&paid_at=is.null";
  const upd = await serviceUpdate(path, row);
  if (!upd.ok) return "error";
  const body = await upd.json();
  if (!Array.isArray(body) || !body.length) return "conflict";
  return "paid";
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method", { status: 405 });
  const secret = env("SQUARE_WEBHOOK_SIGNATURE_KEY");
  const notificationUrl = env("SQUARE_WEBHOOK_NOTIFICATION_URL");
  if (!secret || !notificationUrl) return new Response("webhook secret missing", { status: 500 });
  const raw = await req.text();
  if (raw.length > 1_000_000) return new Response("too large", { status: 413 });
  const header = req.headers.get("x-square-hmacsha256-signature") ?? "";
  const expected = await squareSignature(secret, notificationUrl + raw);
  if (!header || !safeEqual(header, expected)) return new Response("bad signature", { status: 403 });
  const gotEnv = (req.headers.get("square-environment") || "").toLowerCase();
  const wantEnv = env("SQUARE_ENVIRONMENT").toLowerCase();
  if (gotEnv && wantEnv && gotEnv !== wantEnv) return json({ ignored: "environment" });
  let event: { event_id?: string; type?: string; data?: { object?: Record<string, unknown> } };
  try { event = JSON.parse(raw); } catch { return new Response("bad json", { status: 400 }); }
  const eventId = String(event.event_id || "");
  if (!/^[A-Za-z0-9_-]{8,200}$/.test(eventId)) return new Response("bad event", { status: 400 });
  const seen = await serviceInsert("sct_square_events", { id: eventId, type: event.type || "" });
  if (!seen.ok && seen.status !== 409) return new Response("store failed", { status: 500 });
  const d = squareDecision(event);
  const mark = (note: string, paymentId?: string) => serviceUpdate(
    "sct_square_events?id=eq." + encodeURIComponent(eventId),
    paymentId ? { note, payment_id: paymentId } : { note },
  );
  if (d.action !== "pay") {
    await mark(d.reason || d.action);
    return json({ ignored: d.reason || d.action });
  }
  const pay = await findPayment(d.orderId, d.paymentId);
  if (pay) {
    if (pay.method !== "square") {
      await mark("not square", pay.id);
      return json({ ignored: "method" });
    }
    if (pay.square_order_id && d.orderId && pay.square_order_id !== d.orderId) {
      await mark("order mismatch", pay.id);
      return json({ mismatch: true });
    }
    if (pay.status !== "pending") {
      await mark(String(pay.status), pay.id);
      return json({ status: pay.status });
    }
    if (Number(pay.amount_yen) !== Number(d.amount)) {
      await serviceUpdate("sct_payments?id=eq." + pay.id, { note: "amount mismatch" });
      await mark("mismatch", pay.id);
      return json({ mismatch: true });
    }
    const row: Record<string, string> = { status: "paid" };
    if (d.squarePaymentId && ORDER_ID.test(d.squarePaymentId)) row.square_payment_id = d.squarePaymentId;
    if (d.orderId && ORDER_ID.test(d.orderId)) row.square_order_id = d.orderId;
    const upd = await serviceUpdate("sct_payments?id=eq." + pay.id + "&status=eq.pending", row);
    if (!upd.ok) return new Response("pay update failed", { status: 500 });
    await mark("paid", pay.id);
    return json({ paid: true });
  }
  const jippi = await applyJippi(d);
  if (jippi === "paid") {
    await mark("jippi paid");
    return json({ jippi: true });
  }
  if (jippi === "already") {
    await mark("jippi already");
    return json({ jippi: "already" });
  }
  if (jippi === "ambiguous" || jippi === "conflict") {
    await mark("jippi " + jippi);
    return json({ jippi });
  }
  if (jippi === "error") return new Response("jippi update failed", { status: 500 });
  await mark("payment missing");
  return json({ missing: true });
});
