/**
 * Adds or replaces whole namespaces in a locale file, keeping two-space formatting.
 * Usage: node scripts/merge-messages.mjs <locale> <path to json with the namespaces>
 */
import fs from "node:fs";
import path from "node:path";

const [locale, source] = process.argv.slice(2);
if (!locale || !source) {
  console.error("Usage: node scripts/merge-messages.mjs <locale> <file.json>");
  process.exit(1);
}
const target = path.join(process.cwd(), "messages", `${locale}.json`);
const current = JSON.parse(fs.readFileSync(target, "utf8"));
const additions = JSON.parse(fs.readFileSync(source, "utf8"));

function merge(into, from) {
  for (const [key, value] of Object.entries(from)) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      into[key] = merge(typeof into[key] === "object" && into[key] ? into[key] : {}, value);
    } else {
      into[key] = value;
    }
  }
  return into;
}

fs.writeFileSync(target, `${JSON.stringify(merge(current, additions), null, 2)}\n`);
console.log(`merged ${Object.keys(additions).join(", ")} into ${locale}`);
