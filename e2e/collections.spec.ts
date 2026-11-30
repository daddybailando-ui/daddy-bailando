import { expect, test } from "@playwright/test";

test.describe("collection pages (FR-ADM-07)", () => {
  test("an album page lists preview-only tracks and one complete-album purchase", async ({ page, request }) => {
    const response = await request.get("/collections/sample-collection");
    expect(response.status()).toBe(200);
    expect(response.headers()["x-robots-tag"] ?? "").not.toContain("noindex");

    await page.goto("/collections/sample-collection");
    await expect(page.getByRole("heading", { level: 1, name: "Sample collection" })).toBeVisible({ timeout: 20_000 });
    const list = page.getByTestId("collection-songs");
    await expect(list).toBeVisible();
    expect(await list.getByRole("listitem").count()).toBeGreaterThan(0);
    await expect(page.getByRole("button", { name: /^Play:/ }).first()).toBeVisible();
    await expect(page.getByTestId("buy-album")).toBeVisible();
    await expect(list.getByRole("button", { name: /^Buy:/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Add to playlist:/ }).first()).toBeVisible();
    await expect(page.getByText("Play a 30-second preview of each track.")).toBeVisible();
    await expect(page.getByTestId("collection-song-count")).toHaveCount(0);
  });

  test("an unknown collection returns 404", async ({ request }) => {
    const response = await request.get("/collections/does-not-exist");
    expect(response.status()).toBe(404);
  });

  test("collection pages are in the sitemap", async ({ request }) => {
    const response = await request.get("/sitemap.xml");
    expect(await response.text()).toContain("/collections/sample-collection");
  });

  test("the admin collections screen opens for an administrator", async ({ page }) => {
    await page.goto("/admin/collections");
    await expect(page.getByRole("heading", { level: 1, name: "Collections" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "New collection" })).toBeVisible();
  });
});
