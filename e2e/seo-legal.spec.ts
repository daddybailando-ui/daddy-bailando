import { expect, test } from "@playwright/test";

const LEGAL = [
  { path: "/privacy", heading: "Privacy policy" },
  { path: "/terms", heading: "Terms of sale" },
  { path: "/imprint", heading: "Imprint" },
  { path: "/cookies", heading: "Cookie notice" },
  { path: "/licensing-terms", heading: "Licensing terms" },
];

test.describe("legal pages, SEO and security (PRD section 15, M9)", () => {
  for (const { path, heading } of LEGAL) {
    test(`${path} is server rendered with a draft notice`, async ({ request, page }) => {
      const response = await request.get(path);
      expect(response.status()).toBe(200);
      // NFR-01: the content is in the HTML before any script runs.
      expect(await response.text()).toContain(heading);

      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible({ timeout: 20_000 });
      await expect(page.getByTestId("legal-draft")).toBeVisible();
    });
  }

  test("the footer links to every legal page", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Footer navigation" });
    for (const name of ["Privacy", "Terms", "Imprint", "Licensing terms"]) {
      await expect(nav.getByRole("link", { name, exact: true })).toBeVisible({ timeout: 20_000 });
    }
  });

  test("Cookie settings opens from the footer and closes again", async ({ page }) => {
    await page.goto("/");
    const button = page.getByRole("button", { name: "Cookie settings" });
    await expect(async () => {
      await button.click();
      await expect(page.getByTestId("consent-dialog")).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 25_000 });
    await expect(page.getByTestId("consent-dialog")).toContainText("Plausible");
    await page.getByTestId("consent-dialog").getByRole("button", { name: "Close" }).last().click();
    await expect(page.getByTestId("consent-dialog")).toBeHidden();
  });

  test("the cookie banner stays away while no optional service is on", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("consent-banner")).toHaveCount(0);
  });

  test("robots.txt hides private areas and points to the sitemap", async ({ request }) => {
    const text = await (await request.get("/robots.txt")).text();
    expect(text).toContain("Disallow: /admin");
    expect(text).toContain("Disallow: /download/");
    expect(text).toContain("Disallow: /orders/");
    expect(text).toMatch(/Sitemap: .*\/sitemap\.xml/);
  });

  test("the sitemap lists pages and songs in every language with alternates (FR-I18N-04)", async ({ request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).toContain("/songs</loc>");
    expect(xml).toContain("/de/songs</loc>");
    expect(xml).toContain("/fr/about</loc>");
    expect(xml).toContain("/privacy</loc>");
    expect(xml).toContain('hreflang="es"');
    expect(xml).toMatch(/\/songs\/[a-z0-9-]+<\/loc>/);
    expect(xml).not.toContain("/admin");
    expect(xml).not.toContain("/orders/");
    expect(xml).not.toContain("vercel.app");
  });

  test("pages carry a canonical address and language alternates", async ({ page }) => {
    await page.goto("/about");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/about$/);
    await expect(page.locator('link[rel="alternate"][hreflang="de"]')).toHaveAttribute("href", /\/de\/about$/);
    await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute("href", /\/about$/);
    await expect(page.locator('meta[property="og:image"]').first()).toHaveAttribute("content", /\/api\/og\//);
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    const shareImage = await page.locator('meta[property="og:image"]').first().getAttribute("content");
    expect(canonical).not.toContain("vercel.app");
    expect(shareImage).not.toContain("vercel.app");
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
  });

  test("the home page has organisation data and a song page has a breadcrumb trail", async ({ page }) => {
    await page.goto("/");
    const home = await page.locator('script[type="application/ld+json"]').first().textContent();
    expect(JSON.parse(home ?? "{}")).toMatchObject({ "@type": "Organization", name: "Daddy Bailando" });

    await page.goto("/songs/sample-song-1");
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    const types = blocks.map((block) => (JSON.parse(block) as { "@type": string })["@type"]);
    expect(types).toContain("MusicRecording");
    expect(types).toContain("BreadcrumbList");
  });

  test("responses carry the security headers", async ({ request }) => {
    const response = await request.get("/");
    const headers = response.headers();
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["content-security-policy"]).toContain("youtube-nocookie.com");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  });

  test("the site runs without content security violations", async ({ page }) => {
    const violations: string[] = [];
    page.on("console", (message) => {
      if (/content security policy/i.test(message.text())) violations.push(message.text());
    });
    for (const path of ["/", "/songs", "/songs/sample-song-1", "/about", "/privacy"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({ timeout: 20_000 });
    }
    expect(violations).toEqual([]);
  });

  test("filter and search events reach analytics (PRD section 15)", async ({ page, isMobile }) => {
    await page.addInitScript(() => {
      const calls: string[] = [];
      (window as unknown as { __events: string[] }).__events = calls;
      (window as unknown as { plausible: (name: string) => void }).plausible = (name) => {
        calls.push(name);
      };
    });
    await page.goto("/songs");
    if (isMobile) await page.getByRole("button", { name: /^Filters/ }).click();
    const chip = page.getByRole("button", { name: "Disco", exact: true });
    await expect(async () => {
      await chip.click();
      const events = await page.evaluate(() => (window as unknown as { __events: string[] }).__events);
      expect(events).toContain("filter_used");
    }).toPass({ timeout: 25_000 });
  });

  test("an unknown single-segment address shows the 404 page", async ({ page }) => {
    const response = await page.goto("/not-a-real-page");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("link", { name: "Songs" }).first()).toBeVisible({ timeout: 20_000 });
  });
});
