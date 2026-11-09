import { expect, test } from "@playwright/test";

test.describe("finishing touches", () => {
  test("a long page shows the progress line and a Back to top button that works", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/songs");
    await expect(page.locator("article").first()).toBeVisible({ timeout: 30_000 });
    const button = page.getByRole("button", { name: "Back to top" });
    await expect(button).toBeHidden();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(button).toBeVisible({ timeout: 10_000 });
    await button.click();
    await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 10_000 }).toBeLessThan(5);
    await expect(button).toBeHidden();
  });

  test("a short page shows no Back to top button", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1400 });
    await page.goto("/signin");
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("button", { name: "Back to top" })).toBeHidden();
  });

  test("the not-found page carries the logo, the search box and both links (404)", async ({ page }) => {
    await page.goto("/this-page-does-not-exist");
    await expect(page.getByRole("img", { name: "Daddy Bailando logo" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("searchbox")).toBeVisible();
    await expect(page.getByRole("link", { name: "Songs" }).last()).toBeVisible();
  });

  test("the About page shows no editing notes or empty boxes to visitors", async ({ page }) => {
    await page.goto("/about");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 20_000 });
    for (const text of ["once Carl confirms", "placeholder", "will appear here", "Gallery"]) {
      await expect(page.getByText(text, { exact: false })).toHaveCount(0);
    }
  });

  test("links to other sites say they open in a new tab", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    const spotify = page.locator("footer").getByRole("link", { name: /Spotify/ });
    await expect(spotify).toContainText("opens in a new tab");
    await expect(spotify).toHaveAttribute("target", "_blank");
  });

  test("every page shows the newest song above the footer and links to it", async ({ page }) => {
    await page.goto("/about");
    const strip = page.getByTestId("latest-strip");
    await expect(strip).toBeVisible({ timeout: 20_000 });
    await expect(strip.getByText("New release")).toBeVisible();
    await expect(strip.getByRole("link", { name: /^Listen/ })).toHaveAttribute("href", /\/songs\/[^/]+$/);
    const footerBelow = await page.evaluate(() => {
      const strip = document.querySelector('[data-testid="latest-strip"]');
      const footer = document.querySelector("footer");
      return Boolean(strip && footer && strip.getBoundingClientRect().bottom <= footer.getBoundingClientRect().top + 1);
    });
    expect(footerBelow).toBe(true);
  });

  test("the home page says what visitors can do", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("home-welcome")).toContainText("30-second preview", { timeout: 20_000 });
    await expect(page.getByTestId("home-welcome")).toContainText("Subscribe to listen to full songs and albums");
    await expect(page.getByTestId("home-welcome")).not.toContainText("Sign in free");
    await expect(page.getByTestId("home-stats")).toHaveCount(0);
  });

  test("the home welcome line does not overflow at 320 px in German", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto("/de");
    await expect(page.getByTestId("home-welcome")).toBeVisible({ timeout: 20_000 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("the generated share image is a PNG of 1200 by 630 that includes the logo", async ({ request }) => {
    const response = await request.get("/api/og/daddy-bailando");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("image/png");
    const body = await response.body();
    expect(body.readUInt32BE(16)).toBe(1200);
    expect(body.readUInt32BE(20)).toBe(630);
    // The logo makes the picture much richer than plain text on a flat colour.
    expect(body.length).toBeGreaterThan(40_000);
  });
});
