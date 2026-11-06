// Prints the key numbers from the Lighthouse CI reports in .lighthouseci (local helper for M10).
import { readdirSync, readFileSync } from "node:fs";

const dir = ".lighthouseci";
for (const file of readdirSync(dir).filter((name) => name.startsWith("lhr-") && name.endsWith(".json"))) {
  const lhr = JSON.parse(readFileSync(`${dir}/${file}`, "utf8"));
  const a = lhr.audits;
  const score = (key) => Math.round((lhr.categories[key]?.score ?? 0) * 100);
  console.log(
    `${lhr.finalDisplayedUrl}\n  perf ${score("performance")} a11y ${score("accessibility")} bp ${score("best-practices")} seo ${score("seo")}`,
    `\n  FCP ${a["first-contentful-paint"].displayValue} LCP ${a["largest-contentful-paint"].displayValue} TBT ${a["total-blocking-time"].displayValue} CLS ${a["cumulative-layout-shift"].displayValue} SI ${a["speed-index"].displayValue}`,
    `\n  JS bytes ${Math.round((a["total-byte-weight"].numericValue ?? 0) / 1024)} KB total`,
  );
  const bad = Object.values(a)
    .filter((audit) => audit.details?.type === "opportunity" && (audit.details.overallSavingsMs ?? 0) > 150)
    .map((audit) => `${audit.id} (${Math.round(audit.details.overallSavingsMs)} ms)`);
  if (bad.length) console.log(`  opportunities: ${bad.join(", ")}`);
}
