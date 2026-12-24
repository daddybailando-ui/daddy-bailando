import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import { songs } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { contactSchema, licenceRequestSchema, stationRegisterSchema } from "@/lib/validation/forms";
import {
  createContactMessage,
  createLicenceRequest,
  createStationRegistration,
  getStationRegistration,
  listContactMessagesAdmin,
  listLicenceRequestsAdmin,
  listStationRegistrationsAdmin,
  parseRequestKind,
  parseRequestStatus,
  resolveSongIds,
  setRequestStatus,
} from "./requests";

describe("forms and requests (FR-IND, FR-CONT)", () => {
  let db: Db;
  let songId: string;

  beforeAll(async () => {
    db = await createTestDb();
    const [song] = await db
      .insert(songs)
      .values({
        slug: "island-reggae",
        catalogueId: "DB-001",
        title: "Island Reggae",
        rightsHolder: "Daddy Bailando",
        lengthSeconds: 200,
        status: "published",
        style: "Reggae",
      })
      .returning({ id: songs.id });
    songId = song?.id ?? "";
  }, 60_000);

  it("requires consent and a valid email on every form", () => {
    expect(contactSchema.safeParse({ name: "A", email: "nope", topic: "general", message: "Hi", consent: true }).success).toBe(false);
    expect(contactSchema.safeParse({ name: "A", email: "a@b.co", topic: "general", message: "Hi", consent: false }).success).toBe(false);
    expect(contactSchema.safeParse({ name: "A", email: "a@b.co", topic: "general", message: "Hi", consent: true }).success).toBe(true);
  });

  it("rejects unknown roles, uses and station types", () => {
    const base = { name: "A", email: "a@b.co", country: "DE", consent: true };
    expect(licenceRequestSchema.safeParse({ ...base, role: "wizard", use: "live" }).success).toBe(false);
    expect(licenceRequestSchema.safeParse({ ...base, role: "singer", use: "live" }).success).toBe(true);
    expect(stationRegisterSchema.safeParse({ ...base, contactName: "B", name: "Radio X", type: "pirate" }).success).toBe(false);
  });

  it("resolves song slugs and ignores unknown ids", async () => {
    const ids = await resolveSongIds(db, ["00000000-0000-4000-8000-000000000000"], ["island-reggae", "missing"]);
    expect(ids).toEqual([songId]);
  });

  it("stores a licence request with its songs", async () => {
    const licence = licenceRequestSchema.parse({
      name: "Maria",
      email: "maria@example.com",
      role: "singer",
      country: "ES",
      songSlugs: ["island-reggae"],
      use: "live",
      consent: true,
    });
    const { id } = await createLicenceRequest(db, licence);
    const rows = await listLicenceRequestsAdmin(db);
    expect(rows.find((row) => row.id === id)?.status).toBe("new");
  });

  it("rejects archived songs in a licence request", async () => {
    const [archivedSong] = await db
      .insert(songs)
      .values({
        slug: "archived-licence-song",
        catalogueId: "DB-002",
        title: "Archived Licence Song",
        style: "Reggae",
        archivedAt: new Date(),
      })
      .returning();
    if (!archivedSong) throw new Error("Could not create archived song fixture");
    const licence = licenceRequestSchema.parse({
      name: "Maria",
      email: "maria@example.com",
      role: "singer",
      country: "ES",
      songIds: [archivedSong.id],
      use: "live",
      consent: true,
    });

    await expect(createLicenceRequest(db, licence)).rejects.toThrow("Archived songs cannot be requested");
  });

  it("stores a contact message and changes its status", async () => {
    const { id } = await createContactMessage(
      db,
      contactSchema.parse({ name: "Tom", email: "tom@example.com", topic: "download", message: "Link expired", consent: true }),
    );
    expect(await setRequestStatus(db, "contact", id, "replied")).toBe(true);
    const rows = await listContactMessagesAdmin(db);
    expect(rows.find((row) => row.id === id)?.status).toBe("replied");
    expect(await setRequestStatus(db, "contact", "00000000-0000-4000-8000-000000000000", "closed")).toBe(false);
  });

  it("approves a station registration and records the approval time", async () => {
    const { id } = await createStationRegistration(
      db,
      stationRegisterSchema.parse({
        name: "Radio Sol",
        type: "FM",
        country: "ES",
        contactName: "Ana",
        email: "ana@radiosol.example",
        consent: true,
      }),
    );
    expect(await setRequestStatus(db, "station", id, "approved")).toBe(true);
    const station = await getStationRegistration(db, id);
    expect(station?.status).toBe("approved");
    expect(station?.approvedAt).toBeInstanceOf(Date);
    expect((await listStationRegistrationsAdmin(db)).length).toBeGreaterThan(0);
  });

  it("parses kinds and statuses strictly", () => {
    expect(parseRequestKind("station")).toBe("station");
    expect(parseRequestKind("orders")).toBeNull();
    expect(parseRequestStatus("declined")).toBe("declined");
    expect(parseRequestStatus("deleted")).toBeNull();
    expect(parseRequestStatus(42)).toBeNull();
  });
});
