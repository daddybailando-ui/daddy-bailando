import { expect, test, type Page } from "@playwright/test";

/** A click before the page has hydrated does nothing, so retry the click until the effect shows. */
async function clickUntil(page: Page, click: () => Promise<void>, done: () => Promise<void>) {
  await expect(async () => {
    await click();
    await done();
  }).toPass({ timeout: 25_000 });
}

test.describe("song page (FR-SONG)", () => {
  test("shows the breadcrumb, title, tags, credits line and the AI label", async ({ page }) => {
    await page.goto("/songs/sample-song-1");
    const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(crumbs.getByRole("link", { name: "Home" })).toBeVisible();
    await expect(crumbs.getByRole("link", { name: "Songs" })).toBeVisible();
    await expect(crumbs.getByText("Sample Song 1")).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { level: 1, name: "Sample Song 1" })).toBeVisible();

    const tags = page.getByRole("list", { name: "Song details" });
    await expect(tags).toContainText("Reggae");
    await expect(tags).toContainText("Sunny");
    await expect(tags).toContainText("2026");
    await expect(tags).toContainText("3:20");
    await expect(tags).toContainText("English");
    await expect(page.getByText("Music and production: Daddy Bailando")).toBeVisible();

    const label = page.getByRole("link", { name: "Made with AI as a tool" });
    await expect(label).toHaveAttribute("href", "/about#ai");
  });

  test("has story, lyrics and credits tabs, and hides lyrics when there are none", async ({ page }) => {
    await page.goto("/songs/sample-song-1");
    const tabs = page.getByRole("tablist", { name: "About this song" });
    await expect(tabs.getByRole("tab")).toHaveText(["Story and concept", "Lyrics", "Credits and production"]);
    await expect(page.getByRole("tabpanel")).toContainText("A placeholder story");
    await clickUntil(
      page,
      () => tabs.getByRole("tab", { name: "Credits and production" }).click(),
      () => expect(page.getByRole("tabpanel")).toContainText("DB-001", { timeout: 1500 }),
    );
    const panel = page.getByRole("tabpanel");
    await expect(panel.getByRole("row", { name: /Lyrics Carl/ })).toBeVisible();
    await expect(panel).toContainText("All rights reserved. Daddy Bailando");

    await page.goto("/songs/sample-song-2");
    await expect(page.getByRole("tablist", { name: "About this song" }).getByRole("tab", { name: "Lyrics" })).toHaveCount(0);
  });

  test("writes unique search and share data (FR-SONG-12, FR-SONG-13)", async ({ page }) => {
    await page.goto("/songs/sample-song-3");
    await expect(page).toHaveTitle("Sample Song 3 | Daddy Bailando");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /Sample Song 3 by Daddy Bailando/);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/api\/og\/sample-song-3$/);
    await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute("content", "1200");
    await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute("content", "630");
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/songs\/sample-song-3$/);

    const raw = await page.locator('script[type="application/ld+json"]').first().textContent();
    const data = JSON.parse(raw ?? "{}") as Record<string, unknown>;
    expect(data["@type"]).toBe("MusicRecording");
    expect(data.name).toBe("Sample Song 3");
    expect(data.duration).toBe("PT3M12S");
  });

  test("the generated share image is 1200 by 630", async ({ request }) => {
    const response = await request.get("/api/og/sample-song-1");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("image/png");
    const bytes = await response.body();
    // PNG header: width and height are stored at bytes 16 to 23.
    expect(bytes.readUInt32BE(16)).toBe(1200);
    expect(bytes.readUInt32BE(20)).toBe(630);
  });

  test("plays from the player block and shows the preview note", async ({ page }) => {
    await page.goto("/songs/sample-song-1");
    await expect(page.getByTestId("song-play-note")).toHaveText("You are hearing a 30 second preview.");
    await expect(page.getByTestId("song-time")).toHaveText("0:00 / 3:20");
    await clickUntil(
      page,
      () => page.getByRole("button", { name: "Play: Sample Song 1" }).first().click(),
      () => expect(page.getByRole("region", { name: "Player", exact: true })).toBeVisible({ timeout: 3000 }),
    );
    await expect(page.getByRole("region", { name: "Player", exact: true })).toContainText("Sample Song 1");
    await expect(page.getByRole("button", { name: "Pause: Sample Song 1" }).first()).toBeVisible({ timeout: 20_000 });
  });

  test("lists download, licence, platform and share rows in the panel (FR-SONG-05, FR-SONG-18)", async ({ page }) => {
    await page.goto("/songs/sample-song-1");
    const panel = page.getByRole("region", { name: "Listen, buy and licence" });
    await expect(panel.getByText("€1.49")).toBeVisible();
    await expect(panel.getByRole("combobox", { name: "Format" })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Buy" })).toBeVisible();
    // CD orders are off by default, so there is no CD row.
    await expect(panel.getByRole("heading", { name: "Order the CD" })).toHaveCount(0);
    await expect(panel.getByRole("link", { name: "Ask about a licence" })).toHaveAttribute(
      "href",
      "/for-singers-and-radio?song=sample-song-1#licence-request",
    );
    // The song has no links of its own, so the artist links from settings are used.
    const spotify = panel.getByRole("link", { name: "Spotify" });
    await expect(spotify).toHaveAttribute("href", /open\.spotify\.com/);
    await expect(spotify).toHaveAttribute("target", "_blank");
    await expect(panel.getByRole("button", { name: "Share" })).toBeVisible();
  });

  test("Buy opens the checkout dialog (FR-SHOP-01)", async ({ page, isMobile }) => {
    test.skip(isMobile, "the phone uses the sticky bar, tested below");
    await page.goto("/songs/sample-song-1");
    const buy = page.getByRole("region", { name: "Listen, buy and licence" }).getByRole("button", { name: "Buy" });
    await clickUntil(
      page,
      () => buy.click(),
      () => expect(page.getByTestId("checkout-form")).toBeVisible({ timeout: 3000 }),
    );
  });

  test("the sticky Buy bar shows the price on phones only (FR-SONG-11)", async ({ page, isMobile }) => {
    await page.goto("/songs/sample-song-4");
    const bar = page.getByTestId("sticky-buy-bar");
    if (isMobile) {
      await expect(bar).toBeVisible();
      await expect(bar).toContainText("€1.99");
      await expect(bar.getByRole("button", { name: "Buy" })).toBeVisible();
    } else {
      await expect(bar).toBeHidden();
    }
  });

  test("share dialog offers copy, WhatsApp, Facebook, the short link and a QR code (FR-SONG-06)", async ({ page }) => {
    await page.goto("/songs/sample-song-1");
    const open = page.getByRole("region", { name: "Listen, buy and licence" }).getByRole("button", { name: "Share" });
    await clickUntil(
      page,
      () => open.click(),
      () => expect(page.getByRole("dialog", { name: "Share Sample Song 1" })).toBeVisible({ timeout: 3000 }),
    );
    const dialog = page.getByRole("dialog", { name: "Share Sample Song 1" });
    await expect(dialog.getByRole("textbox", { name: "Link to this page" })).toHaveValue(/\/songs\/sample-song-1$/);
    await expect(dialog.getByRole("textbox", { name: "Short link" })).toHaveValue(/\/s\/db001$/);
    await expect(dialog.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=/);
    await expect(dialog.getByRole("link", { name: "Facebook" })).toHaveAttribute("href", /facebook\.com\/sharer/);
    await expect(dialog.getByRole("img", { name: "QR code for Sample Song 1" })).toBeVisible({ timeout: 10_000 });
    const download = dialog.getByRole("link", { name: "Download QR code" });
    await expect(download).toHaveAttribute("download", "sample-song-1-qr.png");
    await expect(download).toHaveAttribute("href", /^data:image\/png;base64,/);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  });

  test("nothing scrolls sideways at 320 px on the song page, the library or an upcoming song", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    for (const path of ["/songs/sample-song-1", "/songs/coming-soon-sample", "/songs"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
  });

  test("shows a version switcher only when the song has versions", async ({ page }) => {
    await page.goto("/songs/sample-song-1");
    await expect(page.getByRole("navigation", { name: "Versions" })).toHaveCount(0);
  });

  test("the video loads only after a click, from the privacy-enhanced address (FR-SONG-07)", async ({ page }) => {
    await page.goto("/songs/sample-song-1");
    const section = page.getByRole("region", { name: "Video" });
    await expect(section.locator("iframe")).toHaveCount(0);
    await clickUntil(
      page,
      () => section.getByRole("button", { name: "Play the video for Sample Song 1" }).click(),
      () => expect(section.locator("iframe")).toHaveCount(1, { timeout: 2000 }),
    );
    await expect(section.locator("iframe")).toHaveAttribute("src", /^https:\/\/www\.youtube-nocookie\.com\/embed\//);
    await expect(page.getByRole("region", { name: "Video" })).toBeVisible();
    // A song with no video has no video block.
    await page.goto("/songs/sample-song-3");
    await expect(page.getByRole("region", { name: "Video" })).toHaveCount(0);
  });

  test("shows six related songs of the same style (FR-SONG-10)", async ({ page }) => {
    await page.goto("/songs/sample-song-1");
    const related = page.getByRole("region", { name: "More songs like this" });
    await expect(related.locator("article")).toHaveCount(6);
    await expect(related).not.toContainText("Sample Song 1");
    await expect(related.locator("article").first()).toContainText("Reggae");
  });

  test("an upcoming song shows its release date and a notify-me form instead of Buy (FR-SONG-15)", async ({ page }) => {
    await page.goto("/songs/coming-soon-sample");
    const block = page.getByTestId("song-upcoming");
    await expect(block).toContainText("Coming soon");
    await expect(block).toContainText("Releases on June 1, 2030");
    await expect(page.getByRole("button", { name: "Buy", exact: true })).toHaveCount(0);
    await expect(page.getByTestId("sticky-buy-bar")).toHaveCount(0);

    const email = block.getByRole("textbox", { name: /Email address/ });
    await clickUntil(
      page,
      () => block.getByRole("button", { name: "Notify me" }).click(),
      () => expect(block.getByText("Enter a valid email address.")).toBeVisible({ timeout: 2000 }),
    );
    await email.fill("fan@example.com");
    await block.getByRole("button", { name: "Notify me" }).click();
    await expect(block.getByText("Please agree so we can email you.")).toBeVisible();
    await block.getByRole("checkbox").click();
    await block.getByRole("button", { name: "Notify me" }).click();
    await expect(page.getByTestId("notify-sent")).toContainText("Check your email");
  });

  test("an unpublished song shows the not-available page with search (FR-SONG-14)", async ({ page }) => {
    const response = await page.goto("/songs/sample-unpublished");
    expect(response?.status()).toBe(404);
    await expect(page.getByTestId("song-unavailable")).toContainText("This song is not available");
    await expect(page.getByRole("search")).toBeVisible();
    await page.getByRole("searchbox", { name: "Search" }).fill("reggae");
    await page.getByRole("search").getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(/\/songs\?q=reggae/);
  });

  test("a removed song goes back to the library (FR-SONG-14)", async ({ request }) => {
    const response = await request.get("/songs/long-gone-song", { maxRedirects: 0 });
    expect([307, 308]).toContain(response.status());
    expect(response.headers().location).toMatch(/\/songs$/);
  });
});

test.describe("short links (PRD section 8)", () => {
  test("redirect with 302 to the song page", async ({ request }) => {
    const response = await request.get("/s/db001?src=qr", { maxRedirects: 0 });
    expect(response.status()).toBe(302);
    expect(response.headers().location).toMatch(/\/songs\/sample-song-1$/);
  });

  test("an unknown code or a hostile one goes to the library", async ({ request }) => {
    for (const code of ["zzzzzz", "%3Cscript%3E", "a".repeat(40)]) {
      const response = await request.get(`/s/${code}`, { maxRedirects: 0 });
      expect(response.status()).toBe(302);
      expect(response.headers().location).toMatch(/\/songs$/);
    }
  });
});

test.describe("404 page", () => {
  test("has a search box and links to Songs and Home", async ({ page }) => {
    const response = await page.goto("/de/this-page-is-not-here");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("search")).toBeVisible();
    await expect(page.getByRole("link", { name: /Browse songs|Songs/ }).first()).toBeVisible();
  });
});

test.describe("notify API", () => {
  test("rejects a bad address, needs consent and ignores bots", async ({ request }) => {
    const bad = await request.post("/api/notify", { data: { email: "nope", purpose: "release", consent: true } });
    expect(bad.status()).toBe(422);
    const noConsent = await request.post("/api/notify", {
      data: { email: "fan@example.com", purpose: "release", consent: false },
    });
    expect(noConsent.status()).toBe(422);
    const bot = await request.post("/api/notify", {
      data: { email: "bot@example.com", purpose: "release", consent: true, website: "http://spam" },
    });
    expect(bot.status()).toBe(200);
    expect(bot.headers()["x-sample-mode"]).toBeUndefined();
    const foreign = await request.post("/api/notify", {
      headers: { origin: "https://evil.example" },
      data: { email: "fan@example.com", purpose: "release", consent: true },
    });
    expect(foreign.status()).toBe(403);
  });
});
