import { createHash, randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { notifySignups } from "@/lib/db/schema";
import type { NotifyInput } from "@/lib/validation/notify";

export type NotifyResult = {
  /** Plain token for the confirmation link; only its hash is stored. Null when already confirmed. */
  confirmToken: string | null;
};

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Stores a notify-me sign-up with the time of consent and the language (double opt-in, PRD section 8).
 * The address stays unconfirmed until the link in the email is used. Signing up twice is harmless.
 */
export async function saveNotifySignup(db: Db, input: Pick<NotifyInput, "email" | "purpose" | "locale">): Promise<NotifyResult> {
  const [existing] = await db
    .select()
    .from(notifySignups)
    .where(and(eq(notifySignups.email, input.email), eq(notifySignups.purpose, input.purpose)))
    .limit(1);

  if (existing?.confirmedAt && !existing.unsubscribedAt) return { confirmToken: null };

  const token = randomBytes(24).toString("base64url");
  const values = {
    confirmTokenHash: hashToken(token),
    consentAt: new Date(),
    unsubscribedAt: null,
    locale: input.locale,
  };

  if (existing) {
    await db.update(notifySignups).set({ ...values, confirmedAt: null }).where(eq(notifySignups.id, existing.id));
  } else {
    await db.insert(notifySignups).values({ email: input.email, purpose: input.purpose, ...values });
  }
  return { confirmToken: token };
}

/** Confirms an address from the link in the email. Returns true when a pending sign-up matched. */
export async function confirmNotifySignup(db: Db, token: string): Promise<boolean> {
  const rows = await db
    .update(notifySignups)
    .set({ confirmedAt: new Date(), confirmTokenHash: null })
    .where(eq(notifySignups.confirmTokenHash, hashToken(token)))
    .returning({ id: notifySignups.id });
  return rows.length > 0;
}
