/** Saves screenshots of a page: node scripts/shot.mjs <url> <out-prefix> [full] */
import { chromium } from "@playwright/test";

const [url, prefix, full] = process.argv.slice(2);
const browser = await chromium.launch();
for (const [name, width, height] of [
  ["desktop", 1280, 720],
  ["phone", 390, 844],
]) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(url);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${prefix}-${name}.png`, fullPage: full === "full" });
}
await browser.close();
