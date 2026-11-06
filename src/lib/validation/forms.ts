import { z } from "zod";

const email = z.string().trim().email().max(254);
const consent = z.literal(true);
const honeypot = z.string().max(200).optional().default("");

export const licenceRoles = ["singer", "band", "radio", "tv", "other"] as const;
export const licenceUses = ["live", "recording", "broadcast", "online_video", "other"] as const;
export const stationTypes = ["FM", "DAB+", "internet", "TV"] as const;
export const contactTopics = ["download", "cd", "licensing", "radio", "general"] as const;

export const licenceRequestSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email,
  role: z.enum(licenceRoles),
  organisation: z.string().trim().max(160).optional().default(""),
  country: z.string().trim().min(1).max(80),
  songIds: z.array(z.string().uuid()).max(20).default([]),
  songSlugs: z.array(z.string().min(1).max(120)).max(20).optional().default([]),
  use: z.enum(licenceUses),
  territory: z.string().trim().max(120).optional().default(""),
  startDate: z.string().trim().max(40).optional().default(""),
  message: z.string().trim().max(4000).optional().default(""),
  consent,
  website: honeypot,
  locale: z.string().min(2).max(8).default("en"),
  turnstileToken: z.string().max(2048).optional().default(""),
});

export const stationRegisterSchema = z.object({
  name: z.string().trim().min(1).max(160),
  website: z.string().trim().url().max(300).optional().or(z.literal("")).default(""),
  type: z.enum(stationTypes),
  country: z.string().trim().min(1).max(80),
  contactName: z.string().trim().min(1).max(120),
  email,
  playlistUrl: z.string().trim().url().max(300).optional().or(z.literal("")).default(""),
  message: z.string().trim().max(4000).optional().default(""),
  consent,
  websiteHp: honeypot,
  locale: z.string().min(2).max(8).default("en"),
  turnstileToken: z.string().max(2048).optional().default(""),
});

export const contactSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email,
  topic: z.enum(contactTopics),
  message: z.string().trim().min(1).max(4000),
  orderNumber: z.string().trim().max(80).optional().default(""),
  consent,
  website: honeypot,
  locale: z.string().min(2).max(8).default("en"),
  turnstileToken: z.string().max(2048).optional().default(""),
});

export type LicenceRequestInput = z.infer<typeof licenceRequestSchema>;
export type StationRegisterInput = z.infer<typeof stationRegisterSchema>;
export type ContactInput = z.infer<typeof contactSchema>;
