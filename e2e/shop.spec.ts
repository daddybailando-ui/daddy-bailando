import { expect, test, type Page } from "@playwright/test";

/** A click before the page has hydrated does nothing, so retry until the dialog is open. */
async function clickUntil(page: Page, click: () => Promise<void>, done: () => Promise<void>) {
  await expect(async () => {
    await click();
    await done();
  }).toPass({ timeout: 25_000 });
}

test.describe("shop checkout (FR-SHOP)", () => {
  test("Buy on a song page opens the checkout dialog", async ({ page, isMobile }) => {
    test.skip(isMobile, "phones use the sticky bar; dialog is the same");
    await page.goto("/songs/sample-song-1");
    const buy = page.getByRole("region", { name: "Listen, buy and licence" }).getByRole("button", { name: "Buy" });
    await clickUntil(
      page,
      () => buy.click(),
      () => expect(page.getByTestId("checkout-form")).toBeVisible({ timeout: 2000 }),
    );
    await expect(page.getByRole("heading", { name: /Buy Sample Song 1/ })).toBeVisible();
    await expect(page.getByLabel(/Email/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Continue to payment|Pay with/i })).toBeVisible();
  });

  test("Buy on the featured card opens the same dialog", async ({ page }) => {
    await page.goto("/");
    const card = page.locator("article[aria-labelledby='featured-title']");
    await expect(card.getByRole("button", { name: "Buy" })).toBeVisible({ timeout: 20_000 });
    await clickUntil(
      page,
      () => card.getByRole("button", { name: "Buy" }).click(),
      () => expect(page.getByTestId("checkout-form")).toBeVisible({ timeout: 2000 }),
    );
    await expect(page.getByRole("heading", { name: /Buy Sample Song 1/ })).toBeVisible();
  });

  test("requires a valid email and the consent box", async ({ page, isMobile }) => {
    test.skip(isMobile, "same dialog as desktop");
    await page.goto("/songs/sample-song-1");
    const buy = page.getByRole("region", { name: "Listen, buy and licence" }).getByRole("button", { name: "Buy" });
    await clickUntil(
      page,
      () => buy.click(),
      () => expect(page.getByTestId("checkout-form")).toBeVisible({ timeout: 2000 }),
    );
    const form = page.getByTestId("checkout-form");
    await form.getByRole("button", { name: /Continue to payment|Pay with/i }).click();
    await expect(form.getByText("Enter a valid email address.")).toBeVisible();
    await expect(form.getByText("Please confirm to continue.")).toBeVisible();

    await form.getByLabel(/Email/i).fill("buyer@example.com");
    await form.getByRole("button", { name: /Continue to payment|Pay with/i }).click();
    await expect(form.getByText("Please confirm to continue.")).toBeVisible();
  });

  test("sample mode shows that buying opens soon after a valid form", async ({ page, isMobile }) => {
    test.skip(isMobile, "same dialog as desktop");
    await page.goto("/songs/sample-song-1");
    const buy = page.getByRole("region", { name: "Listen, buy and licence" }).getByRole("button", { name: "Buy" });
    await clickUntil(
      page,
      () => buy.click(),
      () => expect(page.getByTestId("checkout-form")).toBeVisible({ timeout: 2000 }),
    );
    const form = page.getByTestId("checkout-form");
    await form.getByLabel(/Email/i).fill("buyer@example.com");
    await form.locator('button[role="checkbox"]').click();
    await form.getByRole("button", { name: /Continue to payment|Pay with/i }).click();
    await expect(page.getByRole("status").filter({ hasText: "Buying opens soon" })).toBeVisible({ timeout: 10_000 });
  });

  test("cancelled payment returns to the song with a clear notice (FR-SHOP-17)", async ({ page }) => {
    await page.goto("/songs/sample-song-1?checkout=cancelled");
    const notice = page.getByTestId("checkout-notice");
    await expect(notice).toContainText("Payment cancelled");
    await notice.getByRole("button", { name: "Dismiss" }).click();
    await expect(notice).toHaveCount(0);
    await expect(page).toHaveURL(/\/songs\/sample-song-1$/);
  });

  test("the download help page points people to contact", async ({ page }) => {
    await page.goto("/orders/help");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "I need help" })).toHaveAttribute("href", "/contact?topic=download");
  });

  test("an unknown order page is private and not found", async ({ page }) => {
    const response = await page.goto("/orders/not-a-real-order-token");
    expect(response?.status()).toBe(404);
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  });

  test("a bad download link redirects to help", async ({ page }) => {
    await page.goto("/download/not-a-real-download-token");
    await expect(page).toHaveURL(/\/orders\/help/);
  });
});
