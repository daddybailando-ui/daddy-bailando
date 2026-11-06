/** Lists the elements wider than the viewport. Usage: node scripts/find-overflow.mjs /path [width] */
import { chromium } from "@playwright/test";

const path = process.argv[2] ?? "/";
const width = Number(process.argv[3] ?? 320);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width, height: 640 } });
await page.goto(`http://localhost:3000${path}`);
await page.waitForTimeout(1500);
const result = await page.evaluate((limit) => {
  const found = [];
  for (const element of document.querySelectorAll("body *")) {
    const rect = element.getBoundingClientRect();
    if (rect.right > limit + 0.5 && rect.width > 0) {
      found.push(`${element.tagName.toLowerCase()}.${String(element.className).slice(0, 80)} right=${Math.round(rect.right)} w=${Math.round(rect.width)}`);
    }
  }
  return { overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, found: found.slice(0, 15) };
}, width);
console.log(JSON.stringify(result, null, 2));
await browser.close();
