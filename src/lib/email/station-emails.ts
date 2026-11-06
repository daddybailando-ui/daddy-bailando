import { getTranslations } from "next-intl/server";
import type { Db } from "@/lib/db/client";
import { getStationRegistration } from "@/lib/data/requests";
import { renderEmail } from "@/lib/email/layout";
import { sendEmail, type SendResult } from "@/lib/email/send";
import { loadOgTokens } from "@/lib/og-tokens";
import { getSiteSettings } from "@/lib/settings";

/**
 * Tells the station whether its registration was approved or declined (FR-IND-09). Sent in the
 * language the station used on the form.
 */
export async function sendStationDecision(
  db: Db,
  registrationId: string,
  decision: "approved" | "declined",
): Promise<SendResult> {
  const registration = await getStationRegistration(db, registrationId);
  if (!registration) return { sent: false, reason: "failed" };

  const [settings, tokens, t] = await Promise.all([
    getSiteSettings(),
    loadOgTokens(),
    // The form does not store the language, so stations get English until Phase 2 adds it.
    getTranslations({ locale: "en", namespace: "email" }),
  ]);

  const approved = decision === "approved";
  const { html, text } = renderEmail(
    {
      lang: "en",
      heading: approved ? t("stationApprovedHeading") : t("stationDeclinedHeading"),
      paragraphs: [
        t("stationGreeting", { name: registration.contactName }),
        approved ? t("stationApprovedText", { station: registration.name }) : t("stationDeclinedText", { station: registration.name }),
      ],
      footer: [t("formFooter")],
    },
    tokens,
  );

  return sendEmail(
    {
      to: registration.email,
      subject: approved ? t("stationApprovedSubject") : t("stationDeclinedSubject"),
      html,
      text,
      replyTo: settings.contactEmail,
    },
    `station.${decision}:${registrationId}`,
  );
}
