import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/admin/api";
import { cancelDownloadLinks, getOrderById } from "@/lib/data/orders";
import { writeAudit } from "@/lib/data/songs-admin";

/** Cancels every download link without changing the payment status (FR-SHOP-11). */
export const POST = adminRoute("orders", async (_request, { session, db }, { id }: { id: string }) => {
  const order = await getOrderById(db, id);
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  await cancelDownloadLinks(db, order.id);
  await writeAudit(db, { email: session.email }, "order.cancel_links", order.id);
  return NextResponse.json({ ok: true });
});
