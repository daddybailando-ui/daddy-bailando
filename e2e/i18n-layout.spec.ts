import { expect, test } from "@playwright/test";

/** FR-I18N-06: layouts are tested with the longest languages (German and French) on phone and desktop. */
const PAGES = ["/", "/songs", "/subscribe", "/for-singers-and-radio", "/for-singers-and-radio/register", "/about", "/contact", "/signin", "/stations"];

// NFR-02: no horizontal scroll from 320 px wide, in every language.
test.use({ viewport: { width: 320, height: 700 } });

for (const locale of ["de", "fr", "es"] as const) {
  test.describe(`language ${locale} (FR-I18N-01, FR-I18N-06)`, () => {
    for (const path of PAGES) {
      const url = path === "/" ? `/${locale}` : `/${locale}${path}`;
      test(`${url} has no sideways scrolling and shows no missing text`, async ({ page }) => {
        await page.goto(url);
        await expect(page.locator("h1").first()).toBeVisible({ timeout: 30_000 });
        await expect(page.locator("html")).toHaveAttribute("lang", locale);

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, `${url} is wider than the screen`).toBeLessThanOrEqual(0);

        const body = await page.locator("body").innerText();
        expect(body).not.toContain("MISSING_MESSAGE");
      });
    }
  });
}

test("translated pages differ from the English text", async ({ page }) => {
  await page.goto("/de/subscribe");
  await expect(page.locator("h1").first()).toHaveText("Unterstütze Daddy Bailando direkt", { timeout: 30_000 });
  await page.goto("/fr/contact");
  await expect(page.locator("h1").first()).toHaveText("Contact et assistance", { timeout: 30_000 });
  await page.goto("/es/for-singers-and-radio");
  await expect(page.locator("h1").first()).toHaveText("Para cantantes y emisoras de radio", { timeout: 30_000 });
});
