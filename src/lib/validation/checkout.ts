import { z } from "zod";
import { locales } from "@/i18n/routing";

/**
 * What the browser may send to start a purchase (FR-SHOP-02, FR-SHOP-03). There is no price, no
 * user id and no file path here on purpose: the server decides all of those.
 */
export const checkoutSchema = z.object({
  items: z
    .array(
      z.object({
        songId: z.string().min(1).max(64),
        format: z.enum(["m4a", "mp3", "wav"]),
      }),
    )
    .min(1)
    .max(50)
    .superRefine((items, context) => {
      if (new Set(items.map((item) => item.songId)).size !== items.length) {
        context.addIssue({ code: "custom", message: "A song can only appear once in a purchase", path: [] });
      }
    }),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .pipe(z.email()),
  /** The required box: terms and the digital download rules (FR-SHOP-02). */
  consent: z.literal(true),
  provider: z.enum(["stripe", "paypal"]).optional(),
  locale: z.enum(locales).default("en"),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
