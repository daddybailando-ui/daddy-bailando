import { getTranslations } from "next-intl/server";
import { normalizeContactEmail } from "@/lib/contact-email";
import { sendEmail } from "@/lib/email/send";
import { renderEmail, type EmailDetail } from "@/lib/email/layout";
import { loadOgTokens } from "@/lib/og-tokens";
import { getSiteSettings } from "@/lib/settings";

type Kind = "licence" | "station" | "contact" | "notify-confirm";

/** Emails for the public forms and the notify-me confirmation (FR-IND-06, FR-IND-09, FR-CONT-05, PRD section 8). */
export async function sendFormEmails(input: {
  kind: Kind;
  locale: string;
  toSender: string;
  subjectCarl: string;
  subjectSender: string;
  headingCarl: string;
  headingSender: string;
  introSender: string;
  fields: ReadonlyArray<EmailDetail>;
  confirmUrl?: string;
}): Promise<{ carl: boolean; sender: boolean }> {
  const [settings, tokens, t] = await Promise.all([
    getSiteSettings(),
    loadOgTokens(),
    getTranslations({ locale: input.locale, namespace: "email" }),
  ]);
  const carlTo = normalizeContactEmail(process.env.MAIL_TO_CARL ?? settings.contactEmail);
  const footer = [t("formFooter")];

  let carl = false;
  if (carlTo && input.kind !== "notify-confirm") {
    const content = renderEmail(
      {
        lang: input.locale,
        heading: input.headingCarl,
        paragraphs: [],
        table: { title: input.headingCarl, rows: input.fields },
        footer,
      },
      tokens,
    );
    const result = await sendEmail(
      { to: carlTo, subject: input.subjectCarl, replyTo: input.toSender, html: content.html, text: content.text },
      `${input.kind}.carl`,
    );
    carl = result.sent;
  }

  const senderContent =
    input.kind === "notify-confirm" && input.confirmUrl
      ? renderEmail(
          {
            lang: input.locale,
            heading: input.headingSender,
            paragraphs: [input.introSender],
            button: { label: t("notifyConfirmLink"), url: input.confirmUrl },
            footer,
          },
          tokens,
        )
      : renderEmail(
          {
            lang: input.locale,
            heading: input.headingSender,
            paragraphs: [input.introSender],
            table: { title: input.headingSender, rows: input.fields },
            footer,
          },
          tokens,
        );

  const sender = await sendEmail(
    { to: input.toSender, subject: input.subjectSender, html: senderContent.html, text: senderContent.text },
    `${input.kind}.sender`,
  );

  return { carl, sender: sender.sent || sender.reason === "not_configured" };
}
