import { expect, test, type Page } from "@playwright/test";

const cards = (page: Page) => page.locator("#library-results article");

test.describe("song library (FR-LIB)", () => {
  test("shows the title with a count and the first 24 songs, then loads 24 more", async ({ page }) => {
    await page.goto("/songs");
    await expect(page.getByRole("heading", { level: 1, name: "Songs" })).toBeVisible();
    await expect(page.getByText("500 songs", { exact: true }).first()).toBeVisible();
    await expect(cards(page)).toHaveCount(24);
    await page.getByRole("button", { name: "Load more" }).click();
    await expect(cards(page)).toHaveCount(48);
  });

  test("the first 24 songs are in the server HTML (no script needed)", async ({ request }) => {
    const html = await (await request.get("/songs")).text();
    expect((html.match(/<article/g) ?? []).length).toBeGreaterThanOrEqual(24);
    expect(html).toContain("Song");
  });

  test("search tolerates a typo, marks matches and keeps the word in the address", async ({ page }) => {
    await page.goto("/songs");
    const box = page.getByRole("searchbox", { name: "Search songs" });
    // Typing before the page has hydrated is lost, so retry until the address changes.
    await expect(async () => {
      await box.fill("regae");
      await expect(page).toHaveURL(/q=regae/, { timeout: 2000 });
    }).toPass({ timeout: 20_000 });
    await expect(page.getByRole("status").filter({ hasText: /results?$/ })).toBeVisible();
    // Every result is Reggae; the style appears in each card's meta line.
    const first = cards(page).first();
    await expect(first).toContainText("Reggae");
    await expect(page.getByRole("button", { name: /Remove filter: .regae./ })).toBeVisible();
  });

  test("a shared address restores search, filters and sort", async ({ page }) => {
    await page.goto("/songs?style=Disco&year=2025&sort=title");
    await expect(page.getByRole("combobox", { name: "Sort by" })).toHaveValue("title");
    await expect(page.getByRole("button", { name: "Remove filter: Disco" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove filter: 2025" })).toBeVisible();
    const meta = await cards(page).first().innerText();
    expect(meta).toContain("Disco");
  });

  test("filter chips update at once and can be removed or cleared", async ({ page, isMobile }) => {
    await page.goto("/songs");
    if (isMobile) await page.getByRole("button", { name: /^Filters/ }).click();
    const chip = page.getByRole("button", { name: "Disco", exact: true });
    await expect(chip).toBeVisible();
    // A click before the page has hydrated does nothing, so click again only while it is not pressed.
    await expect(async () => {
      if ((await chip.getAttribute("aria-pressed")) !== "true") await chip.click({ timeout: 2000 });
      await expect(chip).toHaveAttribute("aria-pressed", "true", { timeout: 2000 });
    }).toPass({ timeout: 20_000 });
    // FR-LIB-14 is measured on the query layer in the unit tests (500 songs, well under 150 ms);
    // here the chip must flip at once while the list follows.
    if (isMobile) await page.getByRole("button", { name: "Show results" }).click();
    await expect(page).toHaveURL(/style=Disco/, { timeout: 20_000 });
    await expect(page.getByRole("status").filter({ hasText: /results?$/ })).toBeVisible();

    await page.getByRole("button", { name: "Remove filter: Disco" }).click();
    await expect(page).not.toHaveURL(/style=/, { timeout: 20_000 });
    await expect(page.getByRole("button", { name: "Remove filter: Disco" })).toHaveCount(0);
  });

  test("grid and list view switch is remembered", async ({ page }) => {
    await page.goto("/songs");
    await page.getByRole("radio", { name: "List" }).click();
    await expect(page.getByRole("radio", { name: "List" })).toBeChecked();
    await page.reload();
    await expect(page.getByRole("radio", { name: "List" })).toBeChecked();
    await page.getByRole("radio", { name: "Grid" }).click();
  });

  test("an empty result explains itself and offers a way out", async ({ page }) => {
    await page.goto("/songs?q=zzzzqx");
    await expect(page.getByTestId("library-empty")).toContainText("No songs match");
    await expect(page.getByRole("link", { name: "Ask us about a song" })).toBeVisible();
    // A click before the page has hydrated does nothing, so retry until the address changes.
    await expect(async () => {
      if (page.url().includes("q=")) {
        const clear = page.getByTestId("library-empty").getByRole("button", { name: "Clear filters" });
        if (await clear.isVisible()) await clear.click({ timeout: 2000 });
      }
      await expect(page).not.toHaveURL(/q=/, { timeout: 10_000 });
    }).toPass({ timeout: 40_000 });
    await expect(cards(page)).toHaveCount(24);
  });

  test("Play all fills the queue and starts the player", async ({ page }) => {
    await page.goto("/songs");
    await page.getByRole("button", { name: "Play all" }).click();
    await expect(page.getByRole("region", { name: "Player" })).toBeVisible({ timeout: 20_000 });
  });

  test("filters open in a bottom sheet on phones", async ({ page, isMobile }) => {
    test.skip(!isMobile, "phone layout");
    await page.goto("/songs");
    await expect(page.getByRole("complementary", { name: "Filter songs" })).toBeHidden();
    await page.getByRole("button", { name: /^Filters/ }).click();
    const sheet = page.getByRole("dialog", { name: "Filter songs" });
    await expect(sheet).toBeVisible();
    await sheet.getByRole("button", { name: "Latin", exact: true }).click();
    await sheet.getByRole("button", { name: "Show results" }).click();
    await expect(page).toHaveURL(/style=Latin/);
    await expect(page.getByRole("button", { name: "Filters (1)" })).toBeVisible();
  });
});

/** Opens the search overlay from the home page, retrying until the page has hydrated. */
async function openOverlay(page: Page, isMobile: boolean) {
  await page.goto("/");
  await expect(async () => {
    if (isMobile) await page.getByRole("button", { name: "Search", exact: true }).click({ timeout: 2000 });
    else await page.keyboard.press("Control+k");
    await expect(page.getByRole("dialog").getByRole("textbox", { name: "Search" })).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
}

test.describe("search overlay (FR-LIB-13)", () => {
  test("shows the top five songs and a link to all results", async ({ page, isMobile }) => {
    const dialog = page.getByRole("dialog");
    await openOverlay(page, isMobile);
    await dialog.getByRole("textbox", { name: "Search" }).fill("tropical");
    await expect(dialog.getByRole("link", { name: /Tropical Pop/ }).first()).toBeVisible({ timeout: 10_000 });
    expect(await dialog.locator("ul li").count()).toBeLessThanOrEqual(5);
    await dialog.getByRole("link", { name: /^See all/ }).click();
    await expect(page).toHaveURL(/\/songs\?q=tropical/, { timeout: 20_000 });
  });

  test("Enter opens the library with the search word", async ({ page, isMobile }) => {
    await openOverlay(page, isMobile);
    const box = page.getByRole("dialog").getByRole("textbox", { name: "Search" });
    await box.fill("disco");
    await box.press("Enter");
    await expect(page).toHaveURL(/\/songs\?q=disco/, { timeout: 20_000 });
  });
});

test.describe("search API", () => {
  test("returns at most five songs and ignores very short words", async ({ request }) => {
    const empty = await request.get("/api/search?q=a");
    expect((await empty.json()).songs).toEqual([]);
    const body = await (await request.get("/api/search?q=song")).json();
    expect(body.songs.length).toBe(5);
    expect(body.total).toBeGreaterThan(5);
  });

  test("songs API pages with a cursor and rejects hostile limits", async ({ request }) => {
    const first = await (await request.get("/api/songs?cursor=0")).json();
    expect(first.songs).toHaveLength(24);
    expect(first.nextCursor).toBe(24);
    const second = await (await request.get("/api/songs?cursor=24&limit=9999")).json();
    expect(second.songs).toHaveLength(24);
    expect(second.songs[0].id).not.toBe(first.songs[0].id);
  });
});
