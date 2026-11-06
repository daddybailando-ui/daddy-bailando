import { expect, test } from "@playwright/test";

test.describe("player (FR-PLAY)", () => {
  test("playback starts from a click and continues on the next page", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "the Contact link is inside the menu on a phone");
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Player" })).toHaveCount(0);

    await page.getByRole("button", { name: "Play: Sample Song 1" }).first().click();
    const player = page.getByRole("region", { name: "Player" });
    await expect(player).toBeVisible({ timeout: 20_000 });
    await expect(player).toContainText("Sample Song 1");
    await expect(player).toContainText("Preview");
    await expect(player.getByRole("button", { name: "Pause: Sample Song 1" })).toBeVisible();

    await page.locator("header").getByRole("link", { name: "Contact", exact: true }).click();
    // The first visit to a page compiles it in the dev server, which can take a while.
    await expect(page).toHaveURL(/contact/, { timeout: 30_000 });
    const still = page.getByRole("region", { name: "Player" });
    await expect(still).toContainText("Sample Song 1");
    await expect(still.getByRole("button", { name: "Pause: Sample Song 1" })).toBeVisible();
  });

  test("space pauses when focus is not on a control", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Play: Sample Song 2" }).first().click();
    const player = page.getByRole("region", { name: "Player" });
    await expect(player.getByRole("button", { name: "Pause: Sample Song 2" })).toBeVisible({ timeout: 20_000 });
    await page.getByRole("heading", { name: "Every song, every way to listen or buy", level: 1 }).click();
    await page.keyboard.press("Space");
    await expect(player.getByRole("button", { name: "Play: Sample Song 2" })).toBeVisible();
  });

  test("the phone sheet opens from the mini bar and closes with Escape", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByRole("button", { name: "Play: Sample Song 3" }).first().click();
    await page.getByRole("button", { name: "Open player" }).click();
    await expect(page.getByRole("slider", { name: /Waveform/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Queue" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("slider", { name: /Waveform/ })).toHaveCount(0);
  });
});
