/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vite";

const console = "http://localhost:7070";
// The console accepts only same-origin writes, so the dev server forwards requests as if from it.
const toConsole = { target: console, changeOrigin: true, headers: { origin: console } };

export default defineConfig({
  plugins: [tanstackRouter({ target: "react", autoCodeSplitting: true }), react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { proxy: { "/api": toConsole, "/schema": toConsole, "/q": toConsole } },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "jsdom",
          include: ["src/**/*.test.{ts,tsx}"],
          setupFiles: ["./src/test-setup.ts"],
        },
      },
      {
        // Renders every story in a real browser and fails on accessibility violations.
        extends: true,
        plugins: [storybookTest({ configDir: fileURLToPath(new URL("./.storybook", import.meta.url)) })],
        test: {
          name: "storybook",
          browser: {
            enabled: true,
            headless: true,
            // On Windows use the installed Edge; elsewhere Playwright's Chromium (npx playwright install chromium).
            provider: playwright({
              launchOptions: process.platform === "win32" ? { channel: "msedge" } : {},
            }),
            instances: [{ browser: "chromium" }],
          },
        },
      },
    ],
  },
});
