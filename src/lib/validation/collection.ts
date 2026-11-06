import { z } from "zod";

const description = z
  .string()
  .trim()
  .max(2000)
  .transform((value) => (value === "" ? null : value))
  .nullable()
  .optional();

/** FR-ADM-07: a collection has a title and an optional description. The address (slug) is made from the title. */
export const collectionCreateSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120),
  description,
});

/** The whole collection is saved at once: texts, the ordered song list and the song whose cover is used. */
export const collectionUpdateSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120),
  description,
  songIds: z.array(z.string().uuid()).max(500),
  coverSongId: z.string().uuid().nullable().optional(),
});

export type CollectionCreateInput = z.infer<typeof collectionCreateSchema>;
export type CollectionUpdateInput = z.infer<typeof collectionUpdateSchema>;
