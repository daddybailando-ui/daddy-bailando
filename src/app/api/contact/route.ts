import { NextResponse } from "next/server";
import { createContactMessage } from "@/lib/data/requests";
import { getDb } from "@/lib/db/client";
import { sendFormEmails } from "@/lib/email/form-emails";
import { isSameOrigin } from "@/lib/http";
import { clientKey, isRateLimited } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/spam/turnstile";
import { contactSchema } from "@/lib/validation/forms";

export const dynamic = "force-dynamic";

/** Contact form (FR-CONT-03 to 05). Reply-to is set to the sender so Carl can answer in one click. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const limit = process.env.NODE_ENV === "production" ? 8 : 1000;
  if (await isRateLimited(`contact:${clientKey(request)}`, limit, 10 * 60_000)) {
    return NextResponse.json({ error: "limited" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const parsed = contactSchema.safeParse(body);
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
    const { id } = await createContactMessage(db, parsed.data);
    const fields = [
      { label: "Name", value: parsed.data.name },
      { label: "Email", value: parsed.data.email },
      { label: "Topic", value: parsed.data.topic },
      { label: "Order number", value: parsed.data.orderNumber || "—" },
      { label: "Message", value: parsed.data.message },
      { label: "Message id", value: id },
    ];
    await sendFormEmails({
      kind: "contact",
      locale: parsed.data.locale,
      toSender: parsed.data.email,
      subjectCarl: `Contact (${parsed.data.topic}): ${parsed.data.name}`,
      subjectSender: "We received your message",
      headingCarl: "New contact message",
      headingSender: "We received your message",
      introSender: "Thank you for writing. Carl will reply as soon as he can. A copy of your message is below.",
      fields,
    });
    return NextResponse.json({ ok: true, id });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
