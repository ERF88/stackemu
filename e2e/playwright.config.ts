import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  globalSetup: "./global-setup.ts",
  globalTeardown: "./global-teardown.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { locale: "en-US", trace: "retain-on-failure" },
  projects: [
    {
      name: "chromium",
      // On Windows use the installed Edge; elsewhere Playwright's Chromium (npx playwright install chromium).
      use: { ...devices["Desktop Chrome"], ...(process.platform === "win32" ? { channel: "msedge" } : {}) },
    },
  ],
});
