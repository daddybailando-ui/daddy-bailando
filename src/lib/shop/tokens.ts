import { createHash, createHmac, randomBytes } from "node:crypto";

/**
 * Order page and download links are personal addresses (FR-SHOP-09, FR-SHOP-10). Only a hash of each
 * token is stored. The token itself is derived from the row id with a server secret, so the server
 * can show or email the link again without keeping it, and nobody can guess it.
 */
export type TokenKind = "order" | "download";

const globalForSecret = globalThis as unknown as { __devLinkSecret?: string };

/** True when `LINK_SECRET` is set. Production checkout is off without it. */
export function linkSecretConfigured(): boolean {
  return Boolean(process.env.LINK_SECRET);
}

function secret(): string {
  const configured = process.env.LINK_SECRET;
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") throw new Error("LINK_SECRET is not configured");
  // Development only: a per-process secret, so no secret is ever written into the code.
  globalForSecret.__devLinkSecret ??= randomBytes(32).toString("hex");
  return globalForSecret.__devLinkSecret;
}

export function deriveToken(kind: TokenKind, id: string, key: string = secret()): string {
  return createHmac("sha256", key).update(`${kind}:${id}`).digest("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** A token looks right (43 base64url characters) before the database is asked. */
export function looksLikeToken(value: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(value);
}
