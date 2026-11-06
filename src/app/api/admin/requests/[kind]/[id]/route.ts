import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/admin/api";
import { getStationRegistration, parseRequestKind, parseRequestStatus, setRequestStatus } from "@/lib/data/requests";
import { approveStation, revokeStation } from "@/lib/data/stations";
import { writeAudit } from "@/lib/data/songs-admin";
import { sendStationDecision } from "@/lib/email/station-emails";
import { isUuid } from "@/lib/data/orders";

type Params = { kind: string; id: string };

/**
 * Changes the status of a licence request, station registration or contact message (FR-IND-09,
 * FR-IND-17). Approving or declining a station emails the station either way.
 */
export const POST = adminRoute("requests", async (request, { session, db }, { kind, id }: Params) => {
  const parsedKind = parseRequestKind(kind);
  if (!parsedKind || !isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }
  const status = parseRequestStatus((body as { status?: unknown } | null)?.status);
  if (!status) return NextResponse.json({ error: "Invalid status" }, { status: 422 });
  // Approval and decline only make sense for licence requests and stations.
  if (parsedKind === "contact" && (status === "approved" || status === "declined")) {
    return NextResponse.json({ error: "Invalid status" }, { status: 422 });
  }

  const found = await setRequestStatus(db, parsedKind, id, status);
  if (!found) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await writeAudit(db, { email: session.email }, `request.${parsedKind}.${status}`, id);

  // Approving a station opens its station area; declining or closing it removes that access (FR-IND-11, FR-IND-12).
  if (parsedKind === "station") {
    if (status === "approved") {
      await approveStation(db, id);
    } else if (status === "declined" || status === "closed") {
      const registration = await getStationRegistration(db, id);
      if (registration?.stationId) await revokeStation(db, registration.stationId);
    }
  }

  let emailed: boolean | null = null;
  if (parsedKind === "station" && (status === "approved" || status === "declined")) {
    const result = await sendStationDecision(db, id, status);
    emailed = result.sent;
  }
  return NextResponse.json({ ok: true, emailed });
});
