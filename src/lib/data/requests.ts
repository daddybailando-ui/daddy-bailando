import { desc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { contactMessages, licenceRequests, songs, stationRegistrations } from "@/lib/db/schema";
import { lockSongRows } from "./song-locking";
import type { ContactInput, LicenceRequestInput, StationRegisterInput } from "@/lib/validation/forms";

export type RequestStatus = "new" | "replied" | "approved" | "declined" | "closed";

/** Resolves song slugs from the address into ids so the form can pre-fill (FR-IND-05). */
export async function resolveSongIds(db: Db, songIds: string[], songSlugs: string[]): Promise<string[]> {
  // Nothing from the browser is trusted: keep only ids and slugs that match real songs.
  const ids = new Set<string>();
  if (songIds.length > 0) {
    const rows = await db.select({ id: songs.id }).from(songs).where(inArray(songs.id, songIds));
    for (const row of rows) ids.add(row.id);
  }
  if (songSlugs.length > 0) {
    const rows = await db.select({ id: songs.id }).from(songs).where(inArray(songs.slug, songSlugs));
    for (const row of rows) ids.add(row.id);
  }
  return [...ids];
}

export async function createLicenceRequest(db: Db, input: LicenceRequestInput): Promise<{ id: string }> {
  return db.transaction(async (tx) => {
    const txDb = tx as unknown as Db;
    const candidates = await resolveSongIds(txDb, input.songIds, input.songSlugs);
    const locked = await lockSongRows(txDb, candidates, "key share");
    if (locked.length !== candidates.length) throw new Error("A selected song is no longer available");
    if (locked.some((song) => song.archivedAt)) throw new Error("Archived songs cannot be requested");

    const [row] = await tx
      .insert(licenceRequests)
      .values({
        name: input.name,
        email: input.email,
        role: input.role,
        organisation: input.organisation || null,
        country: input.country,
        songIds: locked.map((song) => song.id),
        use: input.use,
        territory: input.territory || null,
        startDate: input.startDate || null,
        message: input.message || null,
        status: "new",
      })
      .returning({ id: licenceRequests.id });
    if (!row) throw new Error("licence request insert failed");
    return row;
  });
}

export async function createStationRegistration(db: Db, input: StationRegisterInput): Promise<{ id: string }> {
  const [row] = await db
    .insert(stationRegistrations)
    .values({
      name: input.name,
      website: input.website || null,
      type: input.type,
      country: input.country,
      contactName: input.contactName,
      email: input.email,
      playlistUrl: input.playlistUrl || null,
      message: input.message || null,
      status: "new",
    })
    .returning({ id: stationRegistrations.id });
  if (!row) throw new Error("station registration insert failed");
  return row;
}

export async function createContactMessage(db: Db, input: ContactInput): Promise<{ id: string }> {
  const [row] = await db
    .insert(contactMessages)
    .values({
      name: input.name,
      email: input.email,
      topic: input.topic,
      message: input.message,
      orderNumber: input.orderNumber || null,
      status: "new",
    })
    .returning({ id: contactMessages.id });
  if (!row) throw new Error("contact message insert failed");
  return row;
}

export async function listLicenceRequestsAdmin(db: Db) {
  return db.select().from(licenceRequests).orderBy(desc(licenceRequests.createdAt)).limit(200);
}

export async function listStationRegistrationsAdmin(db: Db) {
  return db.select().from(stationRegistrations).orderBy(desc(stationRegistrations.createdAt)).limit(200);
}

export async function listContactMessagesAdmin(db: Db) {
  return db.select().from(contactMessages).orderBy(desc(contactMessages.createdAt)).limit(200);
}

export const REQUEST_STATUSES: ReadonlyArray<RequestStatus> = ["new", "replied", "approved", "declined", "closed"];
export type RequestKind = "licence" | "station" | "contact";

export function parseRequestKind(value: string): RequestKind | null {
  return value === "licence" || value === "station" || value === "contact" ? value : null;
}

export function parseRequestStatus(value: unknown): RequestStatus | null {
  return REQUEST_STATUSES.find((status) => status === value) ?? null;
}

/** Changes the status of a licence request, station registration or contact message (FR-IND-17). */
export async function setRequestStatus(db: Db, kind: RequestKind, id: string, status: RequestStatus): Promise<boolean> {
  if (kind === "licence") {
    const rows = await db
      .update(licenceRequests)
      .set({ status })
      .where(eq(licenceRequests.id, id))
      .returning({ id: licenceRequests.id });
    return rows.length > 0;
  }
  if (kind === "station") {
    const rows = await db
      .update(stationRegistrations)
      .set({ status, approvedAt: status === "approved" ? new Date() : null })
      .where(eq(stationRegistrations.id, id))
      .returning({ id: stationRegistrations.id });
    return rows.length > 0;
  }
  const rows = await db
    .update(contactMessages)
    .set({ status })
    .where(eq(contactMessages.id, id))
    .returning({ id: contactMessages.id });
  return rows.length > 0;
}

export async function getStationRegistration(db: Db, id: string) {
  const [row] = await db.select().from(stationRegistrations).where(eq(stationRegistrations.id, id)).limit(1);
  return row ?? null;
}
