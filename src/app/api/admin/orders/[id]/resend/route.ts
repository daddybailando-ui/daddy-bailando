import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/admin/api";
import { writeAudit } from "@/lib/data/songs-admin";
import { getOrderById } from "@/lib/data/orders";
import { sendOrderEmail } from "@/lib/email/order-emails";

/** Resends the receipt and download link email (FR-SHOP-11). */
export const POST = adminRoute("orders", async (_request, { session, db }, { id }: { id: string }) => {
  const order = await getOrderById(db, id);
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (order.status !== "paid") return NextResponse.json({ error: "Order is not paid" }, { status: 409 });
  const result = await sendOrderEmail(db, order.id, "receipt");
  await writeAudit(db, { email: session.email }, "order.resend", order.id, { sent: result.sent });
  if (!result.sent) return NextResponse.json({ error: "Email could not be sent" }, { status: 502 });
  return NextResponse.json({ ok: true });
});
