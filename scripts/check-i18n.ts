/**
 * FR-I18N-02: missing keys fall back to English and are reported in the build.
 * Exit code stays 0 (fallback is allowed); keys that exist in a locale but not in English fail.
 */
import fs from "node:fs";
import path from "node:path";

type Messages = { [key: string]: string | Messages };

function flatten(messages: Messages, prefix = ""): string[] {
  return Object.entries(messages).flatMap(([key, value]) =>
    typeof value === "string" ? [`${prefix}${key}`] : flatten(value, `${prefix}${key}.`),
  );
}

function load(locale: string): Messages {
  const file = path.join(process.cwd(), "messages", `${locale}.json`);
  return JSON.parse(fs.readFileSync(file, "utf8")) as Messages;
}

const english = new Set(flatten(load("en")));
let failed = false;

for (const locale of ["de", "es", "fr"]) {
  const keys = new Set(flatten(load(locale)));
  const missing = [...english].filter((key) => !keys.has(key));
  const extra = [...keys].filter((key) => !english.has(key));
  console.log(`[i18n] ${locale}: ${keys.size} keys, ${missing.length} fall back to English`);
  if (process.env.I18N_VERBOSE === "1") {
    for (const key of missing) console.log(`  missing ${key}`);
  }
  if (extra.length > 0) {
    failed = true;
    for (const key of extra) console.error(`  [i18n] ${locale} has key not in English: ${key}`);
  }
}

if (failed) process.exit(1);
