import { NextResponse } from "next/server";
import { createStationRegistration } from "@/lib/data/requests";
import { getDb } from "@/lib/db/client";
import { sendFormEmails } from "@/lib/email/form-emails";
import { isSameOrigin } from "@/lib/http";
import { clientKey, isRateLimited } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/spam/turnstile";
import { stationRegisterSchema } from "@/lib/validation/forms";

export const dynamic = "force-dynamic";

/** Station registration (FR-IND-08, FR-IND-09). Stored as pending until Carl approves. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const limit = process.env.NODE_ENV === "production" ? 8 : 1000;
  if (await isRateLimited(`station:${clientKey(request)}`, limit, 10 * 60_000)) {
    return NextResponse.json({ error: "limited" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const parsed = stationRegisterSchema.safeParse(body);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => String(issue.path[0] ?? "form"));
    return NextResponse.json({ error: "invalid", fields: [...new Set(fields)] }, { status: 422 });
  }
  if (parsed.data.websiteHp !== "") return NextResponse.json({ ok: true });
  if (!(await verifyTurnstile(parsed.data.turnstileToken, request.headers.get("x-forwarded-for")))) {
    return NextResponse.json({ error: "spam" }, { status: 400 });
  }

  const db = getDb();
  if (!db) {
    if (process.env.NODE_ENV === "production") return NextResponse.json({ error: "unavailable" }, { status: 503 });
    return NextResponse.json({ ok: true }, { headers: { "x-sample-mode": "1" } });
  }

  try {
    const { id } = await createStationRegistration(db, parsed.data);
    const fields = [
      { label: "Station", value: parsed.data.name },
      { label: "Website", value: parsed.data.website || "—" },
      { label: "Type", value: parsed.data.type },
      { label: "Country", value: parsed.data.country },
      { label: "Contact", value: parsed.data.contactName },
      { label: "Email", value: parsed.data.email },
      { label: "Playlist", value: parsed.data.playlistUrl || "—" },
      { label: "Message", value: parsed.data.message || "—" },
      { label: "Registration id", value: id },
    ];
    await sendFormEmails({
      kind: "station",
      locale: parsed.data.locale,
      toSender: parsed.data.email,
      subjectCarl: `Station registration: ${parsed.data.name}`,
      subjectSender: "We received your station registration",
      headingCarl: "New station registration",
      headingSender: "We received your station registration",
      introSender: "Thank you. Your registration is pending. Carl will email you when it is approved or declined.",
      fields,
    });
    return NextResponse.json({ ok: true, id });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
