import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT ?? 3100);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "on-first-retry",
  },
  // The dev server is used so the admin development sign-in bypass (never available in production)
  // lets the admin screens be tested without Supabase. No DATABASE_URL: the app runs on sample data.
  webServer: {
    command: `npm run dev -- -p ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    env: {
      SHOW_DEV_PAGES: "1",
      ADMIN_DEV_BYPASS: "1",
      DATABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_URL: "",
      // Sign-in is not set up in the tests, so the gate is forced on to exercise the dialog; buying stays open
      // to guests here so the checkout tests run as before.
      AUTH_GATE_FORCE: "1",
      REQUIRE_SIGN_IN_TO_BUY: "0",
    },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } } },
  ],
});
