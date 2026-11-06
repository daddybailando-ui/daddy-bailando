import { NextResponse } from "next/server";
import { saveNotifySignup } from "@/lib/data/notify";
import { getDb } from "@/lib/db/client";
import { sendFormEmails } from "@/lib/email/form-emails";
import { isSameOrigin } from "@/lib/http";
import { clientKey, isRateLimited } from "@/lib/rate-limit";
import { getSiteSettings } from "@/lib/settings";
import { notifySchema } from "@/lib/validation/notify";

export const dynamic = "force-dynamic";

/**
 * Notify-me sign-up for upcoming songs and the plans (FR-SONG-15, FR-SUB-07). Validates, checks for
 * spam, stores the consent and the language, then sends the double opt-in confirmation email.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  // Ten sign-ups in ten minutes per visitor on a live site; development and tests are left alone.
  const limit = process.env.NODE_ENV === "production" ? 10 : 1000;
  if (await isRateLimited(`notify:${clientKey(request)}`, limit, 10 * 60_000)) {
    return NextResponse.json({ error: "limited" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const parsed = notifySchema.safeParse(body);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => String(issue.path[0] ?? "form"));
    return NextResponse.json({ error: "invalid", fields: [...new Set(fields)] }, { status: 422 });
  }
  // A filled honeypot is a bot: answer like a success and store nothing.
  if (parsed.data.website !== "") return NextResponse.json({ ok: true });

  const db = getDb();
  if (!db) {
    // Without a database the site runs on sample data. The sign-up is not kept, so only say
    // "saved" while building; a live site without a database must not pretend.
    if (process.env.NODE_ENV === "production") return NextResponse.json({ error: "unavailable" }, { status: 503 });
    return NextResponse.json({ ok: true }, { headers: { "x-sample-mode": "1" } });
  }

  try {
    const { confirmToken } = await saveNotifySignup(db, parsed.data);
    if (confirmToken) {
      const settings = await getSiteSettings();
      const confirmUrl = `${settings.siteUrl.replace(/\/$/, "")}/api/notify/confirm?token=${encodeURIComponent(confirmToken)}`;
      await sendFormEmails({
        kind: "notify-confirm",
        locale: parsed.data.locale,
        toSender: parsed.data.email,
        subjectCarl: "",
        subjectSender: "Confirm your email for Daddy Bailando",
        headingCarl: "",
        headingSender: "Confirm your email",
        introSender: "Please confirm your email address so we can notify you. The link expires when you confirm or sign up again.",
        fields: [],
        confirmUrl,
      });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
