import { expect, test } from "@playwright/test";

test.describe("station area, signed out (FR-IND-11, FR-IND-12)", () => {
  test("/stations is noindex and asks a visitor to sign in (or says sign-in is not on yet)", async ({ page, request }) => {
    const response = await request.get("/stations");
    expect(response.status()).toBe(200);
    expect(response.headers()["x-robots-tag"]).toContain("noindex");

    await page.goto("/stations");
    await expect(page.getByRole("heading", { level: 1, name: "Sign in to the station area" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("station-console")).toHaveCount(0);
    await expect(page.getByTestId("stations-unavailable").or(page.getByRole("button", { name: "Continue with Google" }))).toBeVisible();
  });

  test("station files and forms are not available without a station sign-in", async ({ request }) => {
    for (const path of ["/api/stations/cue-sheet", "/api/stations/licence", "/api/stations/download?song=x&format=wav"]) {
      const response = await request.get(path);
      expect([401, 503]).toContain(response.status());
    }
    const post = await request.post("/api/stations/play-report", { data: {} });
    expect([401, 503]).toContain(post.status());
  });
});
