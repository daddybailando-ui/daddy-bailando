import { z } from "zod";

/** Today plus one day, in UTC, so a station in the next time zone can report today's broadcast. */
function latestAllowedDay(now = new Date()): string {
  return new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** FR-IND-11 play report form: which song, which day, how many times, and an optional programme name. */
export const playReportSchema = z.object({
  songId: z.string().uuid(),
  playedOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value))
    .refine((value) => value >= "2020-01-01" && value <= latestAllowedDay()),
  plays: z.coerce.number().int().min(1).max(1000),
  programme: z.string().trim().max(120).optional(),
});

export type PlayReportBody = z.infer<typeof playReportSchema>;
