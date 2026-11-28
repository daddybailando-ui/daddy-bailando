import { expect, test } from "@playwright/test";

/**
 * Access until sign-in and the sign-in dialog. The tests run without Supabase, so the gate is forced
 * on (AUTH_GATE_FORCE) and the visitor is always signed out.
 */

test.describe("server-side gate for signed-out visitors", () => {
  test("the session answer says signed out and is never cached", async ({ request }) => {
    const response = await request.get("/api/session");
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(await response.json()).toEqual({ signedIn: false, email: null, name: null, avatarUrl: null });
  });

  test("account pages redirect to sign-in and remember where to return", async ({ page }) => {
    for (const [path, next] of [
      ["/account", "%2Faccount"],
      ["/account/playlists", "%2Faccount%2Fplaylists"],
      ["/account/downloads", "%2Faccount%2Fdownloads"],
      ["/account/orders", "%2Faccount%2Forders"],
    ] as const) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`/signin\\?next=${next}$`));
    }
  });

  test("sign-in refuses a return address on another site", async ({ page }) => {
    await page.goto("/signin?next=https%3A%2F%2Fevil.example%2F");
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible({ timeout: 20_000 });
    const hrefs = await page.locator("a[href]").evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
    expect(hrefs.some((href) => href.includes("evil.example"))).toBe(false);
  });

  test("playlist and download routes answer 401 or 503 without a session, never data", async ({ request }) => {
    for (const response of [await request.get("/api/playlists"), await request.get("/api/account/orders")]) {
      expect([401, 404, 503]).toContain(response.status());
    }
  });

  test("a stream request without a session never returns a full-song address", async ({ request }) => {
    const response = await request.get("/api/stream/00000000-0000-4000-8000-000000000000");
    expect([200, 404, 429, 503]).toContain(response.status());
    if (response.status() === 200) {
      const body = (await response.json()) as { preview?: boolean };
      expect(body.preview).not.toBe(false);
    }
  });
});

test.describe("sign-in dialog (accessibility, WCAG 2.2 AA)", () => {
  test("Add to playlist opens the dialog without leaving the page, and focus returns on Escape", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/songs");
    const button = page.getByRole("button", { name: /^Add to playlist:/ }).first();
    await expect(button).toBeVisible({ timeout: 30_000 });
    const before = page.url();
    await button.focus();
    await button.click();

    const dialog = page.getByRole("dialog", { name: "Sign in to continue" });
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    await expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(page.url()).toBe(before);
    await expect(dialog.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    await expect(dialog.getByLabel("Email address")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Close" })).toBeVisible();

    // Focus is trapped: many tabs never leave the dialog.
    for (let i = 0; i < 12; i++) await page.keyboard.press("Tab");
    const inside = await dialog.evaluate((node) => node.contains(document.activeElement));
    expect(inside).toBe(true);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();
  });

  test("a bad email shows an inline message, not raw text", async ({ page }) => {
    await page.goto("/songs");
    await page.getByRole("button", { name: /^Add to playlist:/ }).first().click();
    const dialog = page.getByRole("dialog", { name: "Sign in to continue" });
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    await dialog.getByLabel("Email address").fill("not-an-email");
    await dialog.getByRole("button", { name: "Email me a sign-in link" }).click();
    await expect(dialog.getByText("Enter a valid email address.")).toBeVisible();
  });

  test("the close button closes it and nothing is remembered", async ({ page }) => {
    await page.goto("/songs");
    await page.getByRole("button", { name: /^Add to playlist:/ }).first().click();
    const dialog = page.getByRole("dialog", { name: "Sign in to continue" });
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toBeHidden();
    expect(await page.evaluate(() => window.localStorage.getItem("db.pendingAction"))).toBeNull();
  });

  test("it is a bottom sheet on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/songs");
    await page.getByRole("button", { name: /^Add to playlist:/ }).first().click();
    const dialog = page.getByRole("dialog", { name: "Sign in to continue" });
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    const panel = dialog.locator("> div");
    await expect
      .poll(async () => {
        const box = await panel.boundingBox();
        return box ? Math.round(box.y + box.height) : 0;
      })
      .toBe(844);
    const box = await panel.boundingBox();
    expect(box?.width).toBe(390);
  });

  test("a preview asks the visitor to subscribe and opens sign-in when they are signed out", async ({ page }) => {
    await page.goto("/songs");
    await page.locator("article h3 a").first().click();
    await expect(page).toHaveURL(/\/songs\/[^/]+$/, { timeout: 30_000 });
    await page.getByRole("button", { name: /^Play:/ }).click();
    const subscribe = page.getByTestId("preview-subscribe");
    await expect(subscribe).toBeVisible({ timeout: 20_000 });
    await subscribe.click();
    const dialog = page.getByRole("dialog", { name: "Sign in to continue" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Sign in to subscribe and hear full songs.")).toBeVisible();
  });

  test("it fades in without moving when the visitor prefers reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/songs");
    await page.getByRole("button", { name: /^Add to playlist:/ }).first().click();
    const dialog = page.getByRole("dialog", { name: "Sign in to continue" });
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    const panel = dialog.locator("> div");
    // The panel ends up unmoved and unscaled; polling covers the first frame while the page is still compiling in dev.
    await expect
      .poll(() => panel.evaluate((node) => getComputedStyle(node).transform), { timeout: 3000 })
      .toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
  });
});
