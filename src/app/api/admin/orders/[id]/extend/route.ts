import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/admin/api";
import { extendDownloadLinks, getOrderById } from "@/lib/data/orders";
import { writeAudit } from "@/lib/data/songs-admin";
import { getSiteSettings } from "@/lib/settings";
import { deliveryFrom } from "@/lib/shop/service";

/** Extends every open download link on the order (FR-SHOP-11). */
export const POST = adminRoute("orders", async (_request, { session, db }, { id }: { id: string }) => {
  const order = await getOrderById(db, id);
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (order.status !== "paid" && order.status !== "disputed") {
    return NextResponse.json({ error: "Order has no downloads to extend" }, { status: 409 });
  }
  const settings = await getSiteSettings();
  const updated = await extendDownloadLinks(db, order.id, deliveryFrom(settings));
  await writeAudit(db, { email: session.email }, "order.extend", order.id, { links: updated });
  return NextResponse.json({ ok: true, links: updated });
});
