import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import { audioJobs, songs } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { runImport } from "./bulk-import";
import { parseCsv } from "./csv";

const actor = { email: "david@example.com" };

const csv = [
  "file_name,title,style,mood,language,release_date,lyrics,music_credit,lyrics_credit,isrc,price,formats,version_label,parent_title",
  'hulu.wav,Hulu Pulu,Tropical Pop,Sunny,en,2026-06-01,"Smile, and dance",Carl Bausch,Wayne Kinnersley,,1.49,m4a|mp3,,',
  "hulu-edit.wav,Hulu Pulu,Tropical Pop,Sunny,en,2026-06-02,,Carl Bausch,,,1.99,m4a,Smile and Dance Edition,",
  "missing.wav,Ghost Song,Reggae,,en,,,,,,,,,",
  "bad.wav,,Disco,,en,,,,,,abc,,,",
].join("\n");

describe("CSV parser", () => {
  it("handles quotes, embedded commas and semicolon delimiters", () => {
    const rows = parseCsv('title;style\n"Hello; World";Reggae\n');
    expect(rows).toEqual([{ title: "Hello; World", style: "Reggae" }]);
    expect(parseCsv(csv)[0]?.lyrics).toBe("Smile, and dance");
  });
});

describe("bulk import (FR-ADM-06, FR-ADM-17)", () => {
  let db: Db;
  beforeAll(async () => {
    db = await createTestDb();
  }, 60_000);

  const files = [
    { name: "hulu.wav", key: "imports/b1/hulu.wav" },
    { name: "hulu.jpg", key: "imports/b1/hulu.jpg" },
    { name: "hulu-edit.wav", key: "imports/b1/hulu-edit.wav" },
    { name: "bad.wav", key: "imports/b1/bad.wav" },
  ];

  it("reports errors per row without writing on a dry run", async () => {
    const report = await runImport(db, actor, csv, files, { dryRun: true });
    expect(report.created).toBe(2);
    expect(report.failed).toBe(2);
    expect(report.rows.find((r) => r.title === "Ghost Song")?.errors[0]).toContain("No uploaded audio file");
    expect(await db.select().from(songs)).toHaveLength(0);
  });

  it("ignores CSV download prices, creates drafts and groups versions under the original", async () => {
    const report = await runImport(db, actor, csv, files);
    expect(report.created).toBe(2);
    const rows = await db.select().from(songs);
    expect(rows.every((row) => row.status === "draft")).toBe(true);
    const original = rows.find((row) => !row.versionLabel);
    const version = rows.find((row) => row.versionLabel);
    expect(version?.parentSongId).toBe(original?.id);
    expect(version?.priceCents).toBe(129);
    expect(original?.priceCents).toBe(129);
    const jobs = await db.select().from(audioJobs);
    expect(jobs.map((job) => job.kind).sort()).toEqual(["audio", "audio", "cover"]);
  });
});
