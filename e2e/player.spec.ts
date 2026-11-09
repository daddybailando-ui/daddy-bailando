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
    await expect(player).toContainText("Preview", { timeout: 20_000 });
    await expect(player.getByRole("button", { name: "Pause: Sample Song 1" })).toBeVisible({ timeout: 20_000 });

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
    const bar = page.getByRole("region", { name: "Player" });
    await expect(bar).toBeVisible({ timeout: 20_000 });
    await bar.getByRole("button", { name: "Now playing", exact: true }).click();
    const sheet = page.getByTestId("now-playing");
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("heading", { name: "Sample Song 3" })).toBeVisible();
    await expect(sheet.getByText("Daddy Bailando")).toBeVisible();
    await expect(sheet.getByText("Preview")).toBeVisible({ timeout: 20_000 });
    await expect(sheet.getByTestId("now-playing-disc")).toBeVisible();
    await expect(sheet.getByRole("slider", { name: "Song position" })).toBeVisible();
    await expect(sheet.getByRole("heading", { name: "Queue" })).toBeVisible();
    await expect(page.getByRole("slider", { name: /Waveform/ })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(bar).toContainText("Sample Song 3");
  });

  test("now playing opens from the bar title and not from play or next", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await page.getByRole("button", { name: "Play: Sample Song 1" }).first().click();
    const bar = page.getByRole("region", { name: "Player" });
    await expect(bar.getByRole("button", { name: "Pause: Sample Song 1" })).toBeVisible({ timeout: 20_000 });
    await bar.getByRole("button", { name: "Pause: Sample Song 1" }).click();
    await expect(page.getByTestId("now-playing")).toHaveCount(0);
    await bar.getByRole("button", { name: "Previous" }).click();
    await expect(page.getByTestId("now-playing")).toHaveCount(0);
    const title = bar.getByRole("button", { name: "Now playing: Sample Song 1" });
    await title.click();
    await expect(page.getByTestId("now-playing")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("now-playing")).toHaveCount(0);
    await expect(title).toBeFocused();
  });
});
