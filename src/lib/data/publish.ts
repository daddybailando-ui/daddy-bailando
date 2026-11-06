import type { SongRow } from "@/lib/db/schema";

export type PublishBlocker =
  | "title"
  | "style"
  | "length"
  | "cover"
  | "stream_copy"
  | "preview"
  | "peaks"
  | "price"
  | "formats"
  | "rights_confirmed"
  | "rights_document"
  | "release_date";

/**
 * FR-ADM-04 / data model: publishing is blocked until required fields are filled and
 * Rights confirmed is ticked with the agreement attached.
 */
export function publishBlockers(
  song: Pick<
    SongRow,
    | "title"
    | "style"
    | "lengthSeconds"
    | "coverKey"
    | "streamKey"
    | "previewKey"
    | "peaksKey"
    | "priceCents"
    | "formats"
    | "rightsConfirmed"
    | "rightsDocumentKey"
    | "status"
    | "releaseAt"
  >,
  target: "published" | "scheduled" = "published",
): PublishBlocker[] {
  const blockers: PublishBlocker[] = [];
  if (!song.title.trim()) blockers.push("title");
  if (!song.style.trim()) blockers.push("style");
  if (song.lengthSeconds <= 0) blockers.push("length");
  // A missing cover does not block publishing (decision 48); the site shows a generated cover.
  if (!song.streamKey) blockers.push("stream_copy");
  if (!song.previewKey) blockers.push("preview");
  if (!song.peaksKey) blockers.push("peaks");
  if (song.priceCents <= 0) blockers.push("price");
  if (song.formats.length === 0) blockers.push("formats");
  if (!song.rightsConfirmed) blockers.push("rights_confirmed");
  if (!song.rightsDocumentKey) blockers.push("rights_document");
  if (target === "scheduled" && !song.releaseAt) blockers.push("release_date");
  return blockers;
}

export class PublishBlockedError extends Error {
  constructor(public readonly blockers: PublishBlocker[]) {
    super(`Publishing blocked: ${blockers.join(", ")}`);
    this.name = "PublishBlockedError";
  }
}

export const BLOCKER_LABELS: Record<PublishBlocker, string> = {
  title: "Title is missing",
  style: "Style is missing",
  length: "Audio length is not known yet (upload audio and wait for processing)",
  cover: "Cover image is missing",
  stream_copy: "Streaming copy is not ready",
  preview: "30 second preview is not ready",
  peaks: "Waveform peaks are not ready",
  price: "Price must be above zero",
  formats: "Choose at least one download format",
  rights_confirmed: "Rights confirmed must be ticked",
  rights_document: "Attach the signed agreement or split sheet",
  release_date: "Scheduled songs need a release date",
};
