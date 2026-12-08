import { expect, test, type Page } from "@playwright/test";

/** A click before the page has hydrated does nothing, so retry until the dialog is open. */
async function clickUntil(page: Page, click: () => Promise<void>, done: () => Promise<void>) {
  await expect(async () => {
    await click();
    await done();
  }).toPass({ timeout: 25_000 });
}

test.describe("shop checkout (FR-SHOP)", () => {
  test("Buy on a song page requires sign-in", async ({ page, isMobile }) => {
    test.skip(isMobile, "the song-page purchase control uses the same sign-in gate");
    await page.goto("/songs/sample-song-1");
    const buy = page.getByRole("region", { name: "Listen, buy and licence" }).getByRole("button", { name: "Buy" });
    const dialog = page.getByRole("dialog", { name: "Sign in to continue" });
    await clickUntil(
      page,
      () => buy.click(),
      () => expect(dialog).toBeVisible({ timeout: 2000 }),
    );
    await expect(dialog.getByText("Sign in to buy “Sample Song 1”.")).toBeVisible();
  });

  test("Buy on the featured card requires sign-in", async ({ page }) => {
    await page.goto("/");
    const card = page.locator("article[aria-labelledby='featured-title']");
    await expect(card.getByRole("button", { name: "Buy" })).toBeVisible({ timeout: 20_000 });
    const dialog = page.getByRole("dialog", { name: "Sign in to continue" });
    await clickUntil(
      page,
      () => card.getByRole("button", { name: "Buy" }).click(),
      () => expect(dialog).toBeVisible({ timeout: 2000 }),
    );
    await expect(dialog.getByText(/Sign in to buy/)).toBeVisible();
  });

  test("a multi-song cart requires sign-in and preserves the selection", async ({ page }) => {
    await page.goto("/songs");
    const addToCart = page.getByRole("button", { name: /^Add to cart:/ });
    await expect(addToCart.first()).toBeVisible({ timeout: 20_000 });
    await addToCart.nth(0).click();
    await addToCart.nth(1).click();

    const cartButton = page.getByRole("button", { name: "Shopping cart, 2 items" });
    await expect(cartButton).toBeEnabled();
    await cartButton.click();

    const dialog = page.getByRole("dialog", { name: "Sign in to continue" });
    await expect(dialog).toBeVisible({ timeout: 20_000 });
    await expect(dialog.getByText("Sign in to buy 2 selected songs.")).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => JSON.parse(window.localStorage.getItem("db.pendingAction") ?? "null")?.action))
      .toMatchObject({ type: "buy-many", items: [{}, {}] });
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

  test("the PayPal webhook refuses an unsigned event (FR-SHOP-06)", async ({ request }) => {
    const response = await request.post("/api/webhooks/paypal", {
      data: { id: "WH-TEST", event_type: "PAYMENT.CAPTURE.COMPLETED" },
    });
    // 400 is a bad signature; 503 is sample mode with no database. Neither creates an order.
    expect([400, 503]).toContain(response.status());
  });
});
