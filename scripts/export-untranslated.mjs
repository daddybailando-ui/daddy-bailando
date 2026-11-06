// Writes the English strings that a locale still has as an identical English copy into a nested JSON file.
// Usage: node scripts/export-untranslated.mjs <locale> <out.json> [skipNamespace,...]
import fs from "node:fs";

const [locale, out, skipArg] = process.argv.slice(2);
const skip = new Set((skipArg ?? "").split(",").filter(Boolean));
const read = (l) => JSON.parse(fs.readFileSync(`messages/${l}.json`, "utf8"));
const en = read("en");
const loc = read(locale);

function pick(a, b) {
  const result = {};
  for (const [key, value] of Object.entries(a)) {
    if (typeof value === "string") {
      if (b?.[key] === value) result[key] = value;
    } else {
      const child = pick(value, b?.[key]);
      if (Object.keys(child).length > 0) result[key] = child;
    }
  }
  return result;
}

const picked = pick(en, loc);
for (const key of skip) delete picked[key];
fs.writeFileSync(out, JSON.stringify(picked, null, 2));
console.log(`${locale}: wrote ${out}`);
