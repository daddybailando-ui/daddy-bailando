// Lists the scripts a page loads, with transfer and unused sizes, from a Lighthouse CI report (local helper for M10).
import { readdirSync, readFileSync } from "node:fs";

const wanted = process.argv[2] ?? "/privacy";
const dir = ".lighthouseci";
for (const file of readdirSync(dir).filter((name) => name.startsWith("lhr-") && name.endsWith(".json"))) {
  const lhr = JSON.parse(readFileSync(`${dir}/${file}`, "utf8"));
  if (!lhr.finalDisplayedUrl.endsWith(wanted)) continue;
  const items = lhr.audits["network-requests"].details.items
    .filter((item) => item.resourceType === "Script")
    .sort((a, b) => b.transferSize - a.transferSize);
  let total = 0;
  for (const item of items) {
    total += item.transferSize;
    console.log(`${Math.round(item.transferSize / 1024)} KB  (${Math.round(item.resourceSize / 1024)} KB raw)  ${item.url.split("/").pop()}`);
  }
  console.log(`total script transfer ${Math.round(total / 1024)} KB`);
  const unused = lhr.audits["unused-javascript"]?.details?.items ?? [];
  for (const item of unused.slice(0, 8)) {
    console.log(`unused ${Math.round(item.wastedBytes / 1024)} KB of ${Math.round(item.totalBytes / 1024)} KB  ${item.url.split("/").pop()}`);
  }
}
