import { expect, test, type Page } from "@playwright/test";

async function clickUntil(page: Page, click: () => Promise<void>, done: () => Promise<void>) {
  await expect(async () => {
    await click();
    await done();
  }).toPass({ timeout: 25_000 });
}

test.describe("Phase 1 pages (FR-SUB, FR-IND, FR-ABOUT, FR-CONT)", () => {
  test("Subscribe shows plans, period switch and notify dialog (FR-SUB)", async ({ page }) => {
    await page.goto("/subscribe");
    await expect(page.getByRole("heading", { level: 1, name: /Support Daddy Bailando/ })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByRole("radiogroup", { name: "Billing period" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Free listener" })).toBeVisible();
    await expect(page.getByRole("region", { name: "All-access" })).toBeVisible();
    await clickUntil(
      page,
      () => page.getByRole("button", { name: "Notify me when All-access opens" }).click(),
      () => expect(page.getByRole("dialog")).toBeVisible({ timeout: 2000 }),
    );
    await expect(page.getByRole("dialog").getByRole("textbox", { name: "Email address" })).toBeVisible();
  });

  test("For singers and radio has entry cards, licence form and radio register link (FR-IND)", async ({ page }) => {
    await page.goto("/for-singers-and-radio?song=sample-song-1");
    await expect(page.getByRole("heading", { level: 1, name: /For singers and radio/ })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByRole("link", { name: /I am a singer/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /I am a radio station/ })).toBeVisible();
    const singers = page.getByRole("region", { name: "What singers can ask for" });
    await expect(singers.getByText("Singers", { exact: true })).toBeVisible();
    const form = singers.getByTestId("licence-form");
    await expect(form).toBeVisible();
    await expect(form.getByRole("textbox", { name: "Name" })).toBeVisible();
    await expect(form.getByText("Songs", { exact: true })).toBeVisible();
    const radio = page.getByRole("region", { name: "For radio and TV" });
    await expect(radio.getByText("Radio stations", { exact: true })).toBeVisible();
    await expect(radio.getByRole("link", { name: "Register your station" })).toHaveAttribute(
      "href",
      "/for-singers-and-radio/register",
    );
    await expect(page.getByText(/AI is used as a tool|artificial intelligence/i)).toHaveCount(0);
    await expect(page.getByText("The full licensing terms will be written by a lawyer")).toHaveCount(0);
  });

  test("station registration page shows the form", async ({ page }) => {
    await page.goto("/for-singers-and-radio/register");
    await expect(page.getByRole("heading", { level: 1, name: "Register your station" })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByTestId("station-form")).toBeVisible();
  });

  test("About shows the Daddy Bailando sound and press kit download (FR-ABOUT)", async ({ page }) => {
    await page.goto("/about");
    await expect(page.getByRole("heading", { level: 1, name: /About/ })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "The Daddy Bailando sound" })).toBeVisible();
    await expect(page.getByText(/sunny rhythms with catchy melodies/i)).toBeVisible();
    await expect(page.getByText(/\b(?:AI|artificial intelligence)\b/i)).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Download press kit" })).toHaveAttribute("href", "/api/press-kit");
    // The header block shows the site logo, not a placeholder (FR-ABOUT-01).
    const logo = page.getByRole("img", { name: "Daddy Bailando logo" });
    await expect(logo).toBeVisible();
    expect(await logo.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
  });

  test("Contact FAQ and form, with download topic preselected (FR-CONT)", async ({ page }) => {
    await page.goto("/contact?topic=download");
    await expect(page.getByRole("heading", { level: 1, name: /Contact/ })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "Frequently asked questions" })).toBeVisible();
    await expect(page.getByText(/Is the music made with AI/i)).toHaveCount(0);
    const form = page.getByTestId("contact-form");
    await expect(form.getByRole("combobox", { name: "Topic" })).toHaveValue("download");
    await expect(form.getByRole("textbox", { name: /Order number/i })).toBeVisible();
    const mail = page.locator('a[href^="mailto:"]').first();
    if ((await mail.count()) > 0) {
      const href = await mail.getAttribute("href");
      expect(href ?? "").not.toMatch(/@[^\s]*[A-Z]/);
    }
  });

  test("press kit ZIP downloads", async ({ request }) => {
    const response = await request.get("/api/press-kit");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/zip");
    expect(response.headers()["content-disposition"]).toContain("daddy-bailando-press-kit.zip");
    expect(response.headers()["content-disposition"] ?? "").not.toMatch(/\d{4}-\d{2}-\d{2}/);
    const body = await response.body();
    expect(body.byteLength).toBeGreaterThan(40);
  });
});
