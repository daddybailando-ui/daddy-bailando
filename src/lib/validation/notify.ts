import { z } from "zod";
import { locales } from "@/i18n/routing";

/** Notify-me sign-up (PRD section 8 and 12). Consent is required; the honeypot must stay empty. */
export const notifySchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .pipe(z.email()),
  purpose: z.enum(["plans", "release", "newsletter"]),
  locale: z.enum(locales).default("en"),
  consent: z.literal(true),
  /** Spam check: real visitors never see this field. */
  website: z.string().max(200).optional().default(""),
});

export type NotifyInput = z.infer<typeof notifySchema>;
