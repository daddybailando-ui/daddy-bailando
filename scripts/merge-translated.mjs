// Merges a translated fragment into messages/<locale>.json, but only for keys that are still an identical
// copy of the English text. Existing translations are never overwritten.
// Usage: node scripts/merge-translated.mjs <locale> <fragment.json>
import fs from "node:fs";

const [locale, fragmentFile] = process.argv.slice(2);
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const en = read("messages/en.json");
const target = read(`messages/${locale}.json`);
const fragment = read(fragmentFile);
let applied = 0;
let skipped = 0;

function apply(source, english, dest) {
  for (const [key, value] of Object.entries(source)) {
    if (typeof value === "string") {
      if (typeof english?.[key] !== "string") {
        console.warn(`  unknown key ${key}`);
      } else if (dest[key] === english[key] || dest[key] === undefined) {
        dest[key] = value;
        applied += 1;
      } else {
        skipped += 1;
      }
    } else {
      dest[key] ??= {};
      apply(value, english?.[key], dest[key]);
    }
  }
}

apply(fragment, en, target);
fs.writeFileSync(`messages/${locale}.json`, `${JSON.stringify(target, null, 2)}\n`);
console.log(`${locale}: ${applied} translated, ${skipped} kept as they were`);
