import { expect, test } from "@playwright/test";

test.describe("admin (M2)", () => {
  test("overview and song list render in sample mode with a clear notice", async ({ page }) => {
    await page.goto("/admin");
    await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
    await expect(page.getByText("DATABASE_URL is not set")).toBeVisible();
    await page.getByRole("link", { name: "Songs", exact: true }).first().click();
    // The first visit compiles the page in development, so allow for it.
    await expect(page.getByRole("heading", { level: 1, name: "Songs" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("button", { name: "Publish", exact: true })).toBeDisabled();
  });

  test("admin routes are kept out of search engines", async ({ page }) => {
    const response = await page.goto("/admin");
    expect(response?.headers()["x-robots-tag"]).toContain("noindex");
  });

  test("admin API refuses unauthenticated-style bad input without a database", async ({ request }) => {
    const response = await request.post("/api/admin/songs", { data: { title: "" } });
    expect([422, 503]).toContain(response.status());
  });

  test("bulk import page explains the columns", async ({ page }) => {
    await page.goto("/admin/import");
    await expect(page.getByRole("heading", { level: 1, name: "Bulk import" })).toBeVisible();
    await expect(page.getByText("file_name")).toBeVisible();
  });
});
