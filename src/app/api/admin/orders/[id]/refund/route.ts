import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/admin/api";
import { getOrderById } from "@/lib/data/orders";
import { writeAudit } from "@/lib/data/songs-admin";
import { getProvider } from "@/lib/payments";
import { refundOrder } from "@/lib/shop/service";

/** Refunds through the payment provider and marks the order refunded (FR-SHOP-11). */
export const POST = adminRoute("orders", async (_request, { session, db }, { id }: { id: string }) => {
  const order = await getOrderById(db, id);
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  const provider = getProvider(order.provider);
  if (!provider.configured()) {
    return NextResponse.json({ error: "Payment provider is not configured" }, { status: 503 });
  }
  const result = await refundOrder(db, order, provider);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.reason === "not_paid" ? "Order cannot be refunded" : "Provider refused the refund" },
      { status: result.reason === "not_paid" ? 409 : 502 },
    );
  }
  await writeAudit(db, { email: session.email }, "order.refund", order.id, { provider: order.provider });
  return NextResponse.json({ ok: true });
});
