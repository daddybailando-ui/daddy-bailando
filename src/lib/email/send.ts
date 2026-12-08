import { Resend } from "resend";
import { normalizeContactEmail } from "@/lib/contact-email";
import { getDb } from "@/lib/db/client";
import { auditLog } from "@/lib/db/schema";

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string | null;
};

export type SendResult = { sent: true } | { sent: false; reason: "not_configured" | "failed" };

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
}

/** Failures are written to the audit log so Carl can see which email did not go out (decision 6). */
async function recordFailure(action: string, target: string, details: string): Promise<void> {
  try {
    const db = getDb();
    if (db) await db.insert(auditLog).values({ actor: "system", action, target, details });
  } catch (error) {
    console.error("[email] could not record the failure", error);
  }
}

/**
 * Sends one email with Resend. Without keys (local development) nothing is sent and the result
 * says so; the caller decides what that means. Never throws.
 */
export async function sendEmail(message: EmailMessage, purpose: string): Promise<SendResult> {
  if (!emailConfigured()) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[email] not sent (no RESEND_API_KEY): ${purpose} to ${message.to}: ${message.subject}`);
    }
    return { sent: false, reason: "not_configured" };
  }
  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from: process.env.MAIL_FROM ?? "",
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
      replyTo: message.replyTo ?? normalizeContactEmail(process.env.MAIL_TO_CARL) ?? undefined,
    });
    if (error) {
      await recordFailure("email.failed", purpose, error.message);
      return { sent: false, reason: "failed" };
    }
    return { sent: true };
  } catch (error) {
    await recordFailure("email.failed", purpose, error instanceof Error ? error.message : "unknown error");
    return { sent: false, reason: "failed" };
  }
}
