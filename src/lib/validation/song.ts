import { z } from "zod";
import { isKarlHeinzMohr } from "@/lib/catalogue/credits";
import { SINGLE_PRICE_CENTS } from "@/lib/shop/prices";

const optionalText = z
  .string()
  .trim()
  .max(20000)
  .transform((value) => (value === "" ? null : value))
  .nullable()
  .optional();

export const songFormats = ["m4a", "mp3", "wav"] as const;

/** Shared by the admin form (browser) and the admin API (server). Money is in cents. */
export const songInputSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  style: z.string().trim().min(1, "Style is required").max(80),
  mood: optionalText,
  language: z.string().trim().min(2).max(8).default("en"),
  story: optionalText,
  lyrics: optionalText,
  productionType: optionalText,
  isrc: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/, "ISRC looks like DEXXX2600001")
    .or(z.literal(""))
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional(),
  explicit: z.boolean().default(false),
  introSeconds: z.number().int().min(0).max(600).nullable().optional(),
  endingType: z.enum(["fade", "cold"]).nullable().optional(),
  priceCents: z.number().int().min(0).max(100000).default(SINGLE_PRICE_CENTS),
  formats: z.array(z.enum(songFormats)).min(1, "Choose at least one format").default(["m4a", "mp3"]),
  cdPriceCents: z.number().int().min(0).max(100000).nullable().optional(),
  status: z.enum(["draft", "scheduled", "published"]).default("draft"),
  releaseAt: z
    .string()
    .datetime({ offset: true })
    .or(z.literal(""))
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional(),
  featured: z.boolean().default(false),
  rightsConfirmed: z.boolean().default(false),
  rightsHolder: optionalText,
  youtubeId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{6,20}$/, "Use the video id, for example dQw4w9WgXcQ")
    .or(z.literal(""))
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional(),
  versionLabel: optionalText,
  parentSongId: z.string().uuid().nullable().optional(),
  credits: z
    .array(
      z.object({
        role: z.string().trim().min(1).max(80),
        name: z.string().trim().min(1).max(120),
      }),
    )
    .default([])
    .superRefine((credits, context) => {
      credits.forEach((credit, index) => {
        if (isKarlHeinzMohr(credit.name) && credit.role.toLowerCase() !== "composer") {
          context.addIssue({
            code: "custom",
            message: "Karl-Heinz Mohr may only be credited as Composer",
            path: [index, "name"],
          });
        }
      });
    }),
  platformLinks: z
    .array(
      z.object({
        platform: z.string().trim().min(1).max(40),
        url: z.string().trim().url().max(500),
      }),
    )
    .default([]),
});

export type SongInput = z.infer<typeof songInputSchema>;
export type SongInputDraft = z.input<typeof songInputSchema>;
