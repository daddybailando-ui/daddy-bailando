import { expect, test } from "@playwright/test";

test.describe("listener accounts, signed out (FR-ACC-01, FR-ACC-10)", () => {
  test("the account page sends a signed-out visitor to sign-in", async ({ page }) => {
    await page.goto("/account");
    await expect(page).toHaveURL(/\/signin\?next=%2Faccount/);
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible({ timeout: 20_000 });
  });

  test("sign-in is noindex and explains what is kept", async ({ page, request }) => {
    const response = await request.get("/signin");
    expect(response.headers()["x-robots-tag"]).toContain("noindex");
    await page.goto("/signin");
    await expect(page.getByText("Your password is stored by the sign-in service, never on this site.")).toBeVisible({
      timeout: 20_000,
    });
  });

  test("sign-in shows either the sign-in options or a clear notice when it is not switched on", async ({ page }) => {
    await page.goto("/signin");
    const unavailable = page.getByTestId("signin-unavailable");
    const google = page.getByRole("button", { name: "Continue with Google" });
    await expect(unavailable.or(google)).toBeVisible({ timeout: 20_000 });
    if (await google.isVisible()) {
      await page.getByRole("button", { name: "Email me a sign-in link" }).click();
      await expect(page.getByText("Enter a valid email address.")).toBeVisible();
    }
  });

  test("a failed email link shows a message", async ({ page }) => {
    await page.goto("/signin?error=callback");
    const unavailable = page.getByTestId("signin-unavailable");
    const failed = page.getByTestId("signin-callback-error");
    await expect(unavailable.or(failed)).toBeVisible({ timeout: 20_000 });
  });

  test("the header has an account link and the German account page redirects within German", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Account" }).first()).toBeVisible({ timeout: 20_000 });
    await page.goto("/de/account");
    await expect(page).toHaveURL(/\/de\/signin\?next=%2Fde%2Faccount/);
  });

  test("account pages that need sign-in do not accept anonymous requests", async ({ request }) => {
    const del = await request.post("/api/account/delete");
    expect([401, 503]).toContain(del.status());
  });

  test("playlist routes refuse guests and foreign sites (FR-ACC-06)", async ({ request }) => {
    for (const response of [
      await request.get("/api/playlists"),
      await request.post("/api/playlists", { data: { title: "Mine" } }),
      await request.put("/api/playlists", { data: { ids: [] } }),
    ]) {
      expect([401, 503]).toContain(response.status());
    }
    const foreign = await request.post("/api/playlists", {
      data: { title: "Mine" },
      headers: { origin: "https://evil.example" },
    });
    expect(foreign.status()).toBe(403);
  });

  test("the playlist pages send guests to sign-in", async ({ page }) => {
    await page.goto("/account/playlists");
    await expect(page).toHaveURL(/\/signin\?next=%2Faccount/);
    const response = await page.goto("/account/playlists/00000000-0000-4000-8000-000000000000");
    await expect(page).toHaveURL(/\/signin\?next=%2Faccount/);
    expect(response?.status()).toBeLessThan(500);
  });

  test("the song page offers saving to a playlist", async ({ page }) => {
    await page.goto("/songs");
    await page.locator("article h3 a").first().click();
    await expect(page).toHaveURL(/\/songs\/[^/]+$/, { timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Add to playlist", exact: true })).toBeVisible({ timeout: 30_000 });
  });
});
