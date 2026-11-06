/** Prints the sideways overflow in px for pages in each language at 320 px. Usage: node scripts/overflow-matrix.mjs [width] */
import { chromium } from "@playwright/test";

const width = Number(process.argv[2] ?? 320);
const pages = ["/", "/songs", "/subscribe", "/for-singers-and-radio", "/for-singers-and-radio/register", "/about", "/contact", "/signin", "/stations"];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width, height: 700 } });
for (const locale of ["", "/de", "/es", "/fr"]) {
  for (const path of pages) {
    const url = `http://localhost:3000${locale}${path === "/" ? (locale ? "" : "/") : path}`;
    await page.goto(url, { waitUntil: "load", timeout: 90_000 });
    await page.waitForTimeout(800);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (over > 0) console.log(`${over}px  ${locale}${path}`);
  }
}
console.log("done");
await browser.close();
