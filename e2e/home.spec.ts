import { expect, test, type Page } from "@playwright/test";

const HEADLINE = "Every song, every way to listen or buy";
const searchBox = (page: Page) => page.getByRole("searchbox", { name: "Search songs" });

test.describe("home (FR-HOME)", () => {
  test("headline and the lead line are in the server HTML (FR-HOME-03)", async ({ request }) => {
    const html = await (await request.get("/")).text();
    expect(html).toContain(HEADLINE);
    expect(html).toContain("One home for all Daddy Bailando music. Listen, buy the files, or ask about licensing.");
    expect(html).toContain("Heard a song? Type the title, style or a line from the lyrics");
  });

  test("hero shows the accent line, headline and search (FR-HOME-02, FR-HOME-04)", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: HEADLINE })).toBeVisible();
    await expect(searchBox(page)).toHaveAttribute(
      "placeholder",
      "Heard a song? Type the title, style or a line from the lyrics",
    );

    const header = await page.locator("header").first().boundingBox();
    const line = await page.locator(".accent-line").boundingBox();
    const title = await page.getByRole("heading", { level: 1 }).boundingBox();
    if (!header || !line || !title) throw new Error("missing boxes");
    expect(line.width).toBe(48);
    expect(line.height).toBe(3);
    // FR-HOME-02: at most 64 px between the header and the hero content, and the line sits above the headline.
    expect(line.y - (header.y + header.height)).toBeLessThanOrEqual(64);
    expect(line.y + line.height).toBeLessThanOrEqual(title.y);
    expect(title.y - (line.y + line.height)).toBeLessThanOrEqual(24);
  });

  test("search lists songs after two characters and Enter opens the library (FR-HOME-04)", async ({ page }) => {
    await page.goto("/");
    const box = searchBox(page);
    await expect(async () => {
      await box.fill("S");
      await box.fill("Sample");
      await expect(page.getByRole("link", { name: /Sample Song 1/ }).first()).toBeVisible({ timeout: 3000 });
    }).toPass({ timeout: 20_000 });
    await expect(page.getByRole("link", { name: /See all \d+ results/ })).toBeVisible();

    await box.press("Enter");
    await expect(page).toHaveURL(/\/songs\?q=Sample$/);
  });

  test("one character shows no result list (FR-HOME-04)", async ({ page }) => {
    await page.goto("/");
    const box = searchBox(page);
    await box.fill("S");
    await expect(page.getByRole("link", { name: /See all/ })).toHaveCount(0);
    await box.press("Escape");
  });

  test("featured release shows label, details, play and price with Buy (FR-HOME-05, FR-HOME-06)", async ({ page }) => {
    await page.goto("/");
    const card = page.locator("article[aria-labelledby='featured-title']");
    await expect(card.getByText("Featured release")).toBeVisible();
    await expect(card.getByRole("heading", { level: 2, name: "Sample Song 1" })).toBeVisible();
    await expect(card.getByText(/\b20\d\d\b/)).toBeVisible();
    await expect(card.getByRole("button", { name: "Buy" })).toBeVisible();
    await expect(card).toContainText("€");
    await expect(card.getByRole("button", { name: "Play: Sample Song 1" })).toBeVisible();
    // FR-HOME-14: the cover (real or generated) is always present.
    await expect(card.getByRole("img", { includeHidden: true }).first()).toBeVisible();
  });

  test("the featured play button starts the player", async ({ page }) => {
    await page.goto("/");
    const card = page.locator("article[aria-labelledby='featured-title']");
    await expect(async () => {
      await card.getByRole("button", { name: "Play: Sample Song 1" }).click({ timeout: 2000 });
      await expect(page.getByRole("region", { name: "Player", exact: true })).toBeVisible({ timeout: 3000 });
    }).toPass({ timeout: 20_000 });
  });

  test("three explore tiles link to the songs and the singers and radio sections (FR-HOME-07)", async ({ page }) => {
    await page.goto("/");
    const tiles = page.getByRole("region", { name: "Explore" });
    await expect(tiles.getByRole("link")).toHaveCount(3);
    await expect(tiles.getByRole("link", { name: /Hear every song/ })).toHaveAttribute("href", "/songs");
    await expect(tiles.getByRole("link", { name: /Backing tracks and demos for singers/ })).toHaveAttribute(
      "href",
      "/for-singers-and-radio#singers",
    );
    await expect(tiles.getByRole("link", { name: /Broadcast-ready files for radio and TV/ })).toHaveAttribute(
      "href",
      "/for-singers-and-radio#radio",
    );
  });

  test("latest releases show six songs and a catalogue link (FR-HOME-08)", async ({ page }) => {
    await page.goto("/");
    const latest = page.getByRole("region", { name: "Latest releases" });
    await expect(latest.locator("article")).toHaveCount(6);
    await expect(latest.getByRole("link", { name: "View full catalogue" })).toHaveAttribute("href", "/songs");
  });

  test("popular songs show six songs once enough songs have plays (FR-HOME-09)", async ({ page }) => {
    await page.goto("/");
    const popular = page.getByRole("region", { name: "Popular songs" });
    await expect(popular.locator("article")).toHaveCount(6);
  });

  test("about strip, singers block and support block link on (FR-HOME-10, FR-HOME-12, FR-HOME-13)", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Read the story" })).toHaveAttribute("href", "/about");
    await expect(page.getByRole("region", { name: "For singers and radio" }).getByRole("listitem")).toHaveCount(3);
    await expect(page.getByRole("region", { name: "For singers and radio" }).getByRole("link")).toHaveAttribute(
      "href",
      "/for-singers-and-radio",
    );
    await expect(page.getByRole("link", { name: "See plans" })).toHaveAttribute("href", "/subscribe");
  });

  test("the partners block stays out of the page until partners are saved (FR-HOME-11)", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("home-partners")).toHaveCount(0);
  });

  test("brand mark and favicon files are served", async ({ page, request }) => {
    await page.goto("/");
    await expect(page.locator("header img").first()).toBeVisible();
    const icon = await request.get("/icon.png");
    expect(icon.status()).toBe(200);
    expect(icon.headers()["content-type"]).toContain("image/png");
    const favicon = await request.get("/favicon.ico");
    expect(favicon.status()).toBe(200);
  });

  test("song cards show style and length badges, a price, Buy and the queue buttons", async ({ page }) => {
    await page.goto("/songs");
    const card = page.locator("article").first();
    await expect(card.getByRole("button", { name: /^Play: / })).toBeVisible();
    await expect(card).toContainText(/\d:\d\d/);
    await expect(card).toContainText("€");
    await expect(card.getByRole("button", { name: /^Buy: / })).toBeVisible();
    await expect(card.getByRole("button", { name: /^Add to queue: / })).toBeVisible();
  });

  test("the German home page shows the German headline", async ({ page }) => {
    await page.goto("/de");
    await expect(page.getByRole("heading", { level: 1, name: "Jeder Song, jeder Weg zum Hören oder Kaufen" })).toBeVisible();
  });
});

test.describe("hero fits the first screen (FR-HOME-01)", () => {
  test.describe("desktop 1280 by 720", () => {
    test.use({ viewport: { width: 1280, height: 720 } });

    test("headline, search and the featured card with Buy are visible without scrolling", async ({ page }, testInfo) => {
      test.skip(testInfo.project.name === "mobile", "desktop size");
      await page.goto("/");
      for (const locator of [
        page.getByRole("heading", { level: 1 }),
        searchBox(page),
        page.locator("article[aria-labelledby='featured-title']").getByRole("button", { name: "Buy" }),
      ]) {
        const box = await locator.boundingBox();
        if (!box) throw new Error("missing box");
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(720);
      }
    });
  });

  test.describe("phone 390 by 844", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("headline and search are visible without scrolling", async ({ page }) => {
      await page.goto("/");
      for (const locator of [page.getByRole("heading", { level: 1 }), searchBox(page)]) {
        const box = await locator.boundingBox();
        if (!box) throw new Error("missing box");
        expect(box.y + box.height).toBeLessThanOrEqual(844);
      }
    });

    test("the featured card sits below the search and the page does not scroll sideways", async ({ page }) => {
      await page.goto("/");
      const search = await searchBox(page).boundingBox();
      const card = await page.locator("article[aria-labelledby='featured-title']").boundingBox();
      if (!search || !card) throw new Error("missing boxes");
      expect(card.y).toBeGreaterThan(search.y);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  });
});
