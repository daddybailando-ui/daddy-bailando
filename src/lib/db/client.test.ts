import { describe, expect, it } from "vitest";
import { pooledDatabaseUrl } from "./client";

const pooler = "aws-0-eu-west-1.pooler.supabase.com";

describe("pooledDatabaseUrl", () => {
  it("moves the Supabase session pooler to transaction mode", () => {
    const raw = `postgresql://postgres.example:secret@${pooler}:5432/postgres`;
    expect(pooledDatabaseUrl(raw)).toBe(`postgresql://postgres.example:secret@${pooler}:6543/postgres`);
  });

  it("leaves a transaction pooler URL unchanged", () => {
    const raw = `postgresql://postgres.example:secret@${pooler}:6543/postgres`;
    expect(pooledDatabaseUrl(raw)).toBe(raw);
  });

  it("leaves the direct migrate host unchanged", () => {
    const raw = "postgresql://postgres:secret@db.example.supabase.co:5432/postgres";
    expect(pooledDatabaseUrl(raw)).toBe(raw);
  });

  it("returns a value that is not a URL unchanged", () => {
    expect(pooledDatabaseUrl("not a url")).toBe("not a url");
  });
});
