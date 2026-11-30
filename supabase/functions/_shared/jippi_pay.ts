// レオ実費（leo_jippi）の Square 入金を、1件の支払いに一意に結び付けられるときだけ採用する。
// 順番: 注文ID、支払いリンクID、リンク文面の児童名、その月で金額が1件だけの pay_link_amount。
// 金額だけが同じ行が2件以上あるときは結び付けない。推測しない。
import { jippiNeedsLink } from "./jippi_link.ts";

export type JippiRow = {
  ym: string;
  child: string;
  lunch?: unknown;
  snack?: unknown;
  burden?: unknown;
  adjust_yen?: unknown;
  pay_link?: unknown;
  pay_link_amount?: unknown;
  paid_at?: unknown;
  square_payment_link_id?: unknown;
  square_order_id?: unknown;
  square_payment_id?: unknown;
};

export type JippiPayment = {
  ym: string | null;
  amount: number;
  orderId: string | null;
  paymentLinkId: string | null;
  squarePaymentId: string | null;
  paidAt: string | null;
  labelChild: string | null;
};

export type JippiMatch =
  | { ok: true; ym: string; child: string; reason: "order" | "link" | "label" | "unique_amount" | "already" }
  | { ok: false; reason: "none" | "ambiguous" | "conflict" | "no_ym" };

export function parseJippiPaymentNote(note: unknown): string | null {
  if (typeof note !== "string") return null;
  const m = note.trim().match(/^leo-jippi (\d{4}-(0[1-9]|1[0-2]))$/);
  return m ? m[1] : null;
}

export function jippiOrderLabel(ym: string, child: string) {
  const [y, mo] = ym.split("-");
  return ("レオ 実費 " + y + "年" + Number(mo) + "月 " + child).slice(0, 200);
}

export function parseJippiOrderLabel(label: unknown, ym: string): string | null {
  if (typeof label !== "string" || !ym) return null;
  const [y, mo] = ym.split("-");
  const prefix = "レオ 実費 " + y + "年" + Number(mo) + "月 ";
  if (!label.startsWith(prefix)) return null;
  const child = label.slice(prefix.length).trim();
  return child || null;
}

export function sameSquareId(a: unknown, b: unknown) {
  return typeof a === "string" && typeof b === "string" && a.length > 0 && a === b;
}

function rowYm(row: JippiRow, fallback: string | null) {
  return typeof row.ym === "string" && row.ym ? row.ym : fallback;
}

function pick(rows: JippiRow[], pred: (r: JippiRow) => boolean, ym: string | null, pay: JippiPayment, reason: "order" | "link" | "label"): JippiMatch {
  const hit = rows.filter(pred);
  if (hit.length === 1) {
    const r = hit[0];
    const y = rowYm(r, ym);
    if (!y || !r.child) return { ok: false, reason: "none" };
    if (r.paid_at) {
      if (pay.squarePaymentId && sameSquareId(r.square_payment_id, pay.squarePaymentId)) {
        return { ok: true, ym: y, child: String(r.child), reason: "already" };
      }
      return { ok: false, reason: "conflict" };
    }
    return { ok: true, ym: y, child: String(r.child), reason };
  }
  if (hit.length > 1) return { ok: false, reason: "ambiguous" };
  return { ok: false, reason: "none" };
}

export function matchJippiPayment(rows: JippiRow[], pay: JippiPayment): JippiMatch {
  if (pay.squarePaymentId) {
    const same = rows.filter((r) => sameSquareId(r.square_payment_id, pay.squarePaymentId));
    if (same.length === 1) {
      const y = rowYm(same[0], pay.ym);
      if (y && same[0].child) return { ok: true, ym: y, child: String(same[0].child), reason: "already" };
    }
    if (same.length > 1) return { ok: false, reason: "ambiguous" };
  }
  if (pay.orderId) {
    const m = pick(rows, (r) => sameSquareId(r.square_order_id, pay.orderId), pay.ym, pay, "order");
    if (m.ok || m.reason !== "none") return m;
  }
  if (pay.paymentLinkId) {
    const m = pick(rows, (r) => sameSquareId(r.square_payment_link_id, pay.paymentLinkId), pay.ym, pay, "link");
    if (m.ok || m.reason !== "none") return m;
  }
  const ym = pay.ym;
  if (!ym) return { ok: false, reason: "no_ym" };
  const month = rows.filter((r) => r.ym === ym);
  if (pay.labelChild) {
    const m = pick(month, (r) => r.child === pay.labelChild, ym, pay, "label");
    if (m.ok || m.reason !== "none") return m;
  }
  const unpaid = month.filter((r) => !r.paid_at && Number(r.pay_link_amount) === pay.amount);
  if (unpaid.length === 1 && unpaid[0].child) {
    return { ok: true, ym, child: String(unpaid[0].child), reason: "unique_amount" };
  }
  if (unpaid.length > 1) return { ok: false, reason: "ambiguous" };
  return { ok: false, reason: "none" };
}

export function jippiChargeOf(row: JippiRow) {
  const plan = jippiNeedsLink(row);
  return plan.action === "bad" ? null : plan.amount;
}
