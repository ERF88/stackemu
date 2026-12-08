import { expect, type Page, test } from "@playwright/test";
import { stacks } from "../stacks";

async function choose(page: Page, settingsName: string, option: string) {
  await page.getByRole("button", { name: settingsName }).click();
  await page.getByRole("menuitemradio", { name: option }).click();
}

test.beforeEach(async ({ page }) => {
  await page.goto(stacks.missing.url);
});

test("switchesToPortugueseAndKeepsIt", async ({ page }) => {
  await choose(page, "Settings", "Português (Brasil)");
  await page.reload();
  await expect(page.getByText("Nenhum stackemu.yaml encontrado")).toBeVisible();
});

test("switchesToDarkThemeAndKeepsIt", async ({ page }) => {
  await choose(page, "Settings", "Dark");
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("switchesToCompactDensityAndKeepsIt", async ({ page }) => {
  await choose(page, "Settings", "Compact");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-density", "compact");
});
