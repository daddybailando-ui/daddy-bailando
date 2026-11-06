import { readFile } from "node:fs/promises";
import { join } from "node:path";

export type OgTokens = { bg: string; surface: string; text: string; soft: string; accent: string };

const FALLBACK: OgTokens = { bg: "#0e0e12", surface: "#15151b", text: "#f5f3ef", soft: "#a9a7b3", accent: "#e8590c" };

let cached: OgTokens | null = null;

let cachedLogo: string | null | undefined;

/** The round logo as a data address, so generated share images can show it. Null if the file cannot be read. */
export async function loadOgLogo(): Promise<string | null> {
  if (cachedLogo !== undefined) return cachedLogo;
  try {
    const file = await readFile(join(process.cwd(), "src", "assets", "logo.png"));
    cachedLogo = `data:image/png;base64,${file.toString("base64")}`;
  } catch {
    cachedLogo = null;
  }
  return cachedLogo;
}

/**
 * Generated images cannot use CSS variables, so the colours are read from the design tokens in
 * `src/app/globals.css` (PRD section 4.2). The stylesheet stays the only place they are defined.
 */
export async function loadOgTokens(): Promise<OgTokens> {
  if (cached) return cached;
  try {
    const css = await readFile(join(process.cwd(), "src", "app", "globals.css"), "utf8");
    const read = (name: string, fallback: string) =>
      new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{3,8})\\s*;`).exec(css)?.[1] ?? fallback;
    cached = {
      bg: read("bg", FALLBACK.bg),
      surface: read("surface", FALLBACK.surface),
      text: read("text", FALLBACK.text),
      soft: read("text-soft", FALLBACK.soft),
      accent: read("accent", FALLBACK.accent),
    };
  } catch {
    cached = FALLBACK;
  }
  return cached;
}
