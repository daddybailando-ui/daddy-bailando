import { NextResponse } from "next/server";
import { createLicenceRequest } from "@/lib/data/requests";
import { getDb } from "@/lib/db/client";
import { sendFormEmails } from "@/lib/email/form-emails";
import { isSameOrigin } from "@/lib/http";
import { clientKey, isRateLimited } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/spam/turnstile";
import { licenceRequestSchema } from "@/lib/validation/forms";

export const dynamic = "force-dynamic";

/** Licence request form (FR-IND-05, FR-IND-06). */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const limit = process.env.NODE_ENV === "production" ? 8 : 1000;
  if (await isRateLimited(`licence:${clientKey(request)}`, limit, 10 * 60_000)) {
    return NextResponse.json({ error: "limited" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const parsed = licenceRequestSchema.safeParse(body);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => String(issue.path[0] ?? "form"));
    return NextResponse.json({ error: "invalid", fields: [...new Set(fields)] }, { status: 422 });
  }
  if (parsed.data.website !== "") return NextResponse.json({ ok: true });
  if (!(await verifyTurnstile(parsed.data.turnstileToken, request.headers.get("x-forwarded-for")))) {
    return NextResponse.json({ error: "spam" }, { status: 400 });
  }

  const db = getDb();
  if (!db) {
    if (process.env.NODE_ENV === "production") return NextResponse.json({ error: "unavailable" }, { status: 503 });
    return NextResponse.json({ ok: true }, { headers: { "x-sample-mode": "1" } });
  }

  try {
    const { id } = await createLicenceRequest(db, parsed.data);
    const fields = [
      { label: "Name", value: parsed.data.name },
      { label: "Email", value: parsed.data.email },
      { label: "Role", value: parsed.data.role },
      { label: "Organisation", value: parsed.data.organisation || "—" },
      { label: "Country", value: parsed.data.country },
      { label: "Use", value: parsed.data.use },
      { label: "Territory", value: parsed.data.territory || "—" },
      { label: "Start", value: parsed.data.startDate || "—" },
      { label: "Message", value: parsed.data.message || "—" },
      { label: "Request id", value: id },
    ];
    await sendFormEmails({
      kind: "licence",
      locale: parsed.data.locale,
      toSender: parsed.data.email,
      subjectCarl: `Licence request from ${parsed.data.name}`,
      subjectSender: "We received your licence request",
      headingCarl: "New licence request",
      headingSender: "We received your licence request",
      introSender: "Thank you. Carl will reply with terms and next steps. A copy of what you sent is below.",
      fields,
    });
    return NextResponse.json({ ok: true, id });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
