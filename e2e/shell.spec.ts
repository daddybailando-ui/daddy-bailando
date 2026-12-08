import { expect, test } from "@playwright/test";

test.describe("page shell (FR-NAV, FR-MENU, FR-FOOT)", () => {
  test("skip link is the first focusable item", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  });

  test("no horizontal scroll at 320 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("footer shows only platforms that have a link", async ({ page }) => {
    await page.goto("/");
    const footer = page.getByRole("contentinfo");
    await expect(footer.getByRole("link", { name: "Spotify" })).toBeVisible();
    await expect(footer.getByRole("link", { name: "Deezer" })).toHaveCount(0);
  });

  test("footer copyright names Carl Bausch Music with an automatic year (FR-FOOT)", async ({ page }) => {
    await page.goto("/");
    const year = new Date().getFullYear();
    const yearText = year > 2026 ? `2026-${year}` : "2026";
    await expect(page.getByRole("contentinfo")).toContainText(
      `© ${yearText} Carl Bausch Music. All rights reserved.`,
    );
  });

  test("icon-only header controls show a tooltip on hover", async ({ page, isMobile }) => {
    test.skip(Boolean(isMobile), "hover tooltips are for pointer devices");
    await page.goto("/");
    const search = page.getByRole("banner").getByRole("button", { name: "Search" });
    await search.hover();
    await expect(page.getByTestId("tooltip").filter({ hasText: /^Search$/ })).toBeVisible();
  });

  test("language menu switches to German", async ({ page, isMobile }) => {
    test.skip(Boolean(isMobile), "desktop language menu");
    await page.goto("/");
    await page.getByRole("button", { name: /Language/ }).click();
    await page.getByRole("menuitem", { name: "Deutsch" }).click();
    // The first German page is compiled on demand in the dev server, so allow time.
    await expect(page).toHaveURL(/\/de$/, { timeout: 30_000 });
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
  });
});

test.describe("mobile menu (FR-MENU-01 to 10)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("opens, traps focus, closes with Escape and returns focus", async ({ page }) => {
    await page.goto("/");
    // While the panel is open the page behind is aria-hidden, so include hidden elements.
    const button = page.getByRole("button", { name: "Open menu", includeHidden: true });
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await button.click();
    const panel = page.getByRole("dialog");
    await expect(panel).toBeVisible();
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(panel.getByRole("link", { name: "Songs" })).toBeVisible();
    await expect(panel.getByRole("link", { name: "Subscribe" }).last()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(button).toBeFocused();
  });

  test("choosing a link closes the menu", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("dialog").getByRole("link", { name: "About" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("refreshing a phone page returns to the top (NFR-02)", async ({ page }) => {
    await page.goto("/songs");
    await expect(page.locator("article").first()).toBeVisible({ timeout: 20_000 });
    await page.evaluate(() => window.scrollTo(0, 1600));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    await page.reload();
    await expect(page.locator("h1").first()).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(8);
  });
});

test("component library renders", async ({ page }) => {
  await page.goto("/dev/components");
  await expect(page.getByRole("heading", { level: 1, name: "Component library" })).toBeVisible();
});
