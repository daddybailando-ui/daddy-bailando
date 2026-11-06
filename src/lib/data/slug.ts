import { randomInt } from "node:crypto";

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** Letters and digits without look-alikes (no 0, O, 1, I, l). */
const SHORT_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";

export function generateShortCode(length = 6): string {
  let code = "";
  for (let i = 0; i < length; i += 1) code += SHORT_ALPHABET[randomInt(SHORT_ALPHABET.length)];
  return code;
}

export function formatCatalogueId(n: number): string {
  return `DB-${String(n).padStart(3, "0")}`;
}
