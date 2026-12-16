import { expect, test } from "@playwright/test";
import { stacks } from "../stacks";

test("missingProjectShowsTheExample", async ({ page }) => {
  await page.goto(stacks.missing.url);
  await expect(page.getByText("No stackemu.yaml found")).toBeVisible();
  await expect(page.getByText("version: 1")).toBeVisible();
});

test("invalidProjectShowsTheErrorPath", async ({ page }) => {
  await page.goto(stacks.invalid.url);
  await expect(page.getByText("stackemu.yaml has errors")).toBeVisible();
  await expect(page.getByText("services.nope")).toBeVisible();
});

test("emptyProjectShowsNoServices", async ({ page }) => {
  await page.goto(stacks.empty.url);
  await expect(page.getByText("No services enabled")).toBeVisible();
});

test("clientRoutesFallBackToTheApp", async ({ page }) => {
  await page.goto(`${stacks.empty.url}/services/unknown`);
  await expect(page.getByRole("navigation", { name: "Services" })).toBeVisible();
});

test("theAppIsRevalidatedWhileHashedAssetsAreCachedForGood", async ({ request }) => {
  for (const path of ["/", "/services/unknown"]) {
    const page = await request.get(`${stacks.empty.url}${path}`);
    expect(page.headers()["cache-control"]).toBe("no-cache");
  }
  const html = await (await request.get(stacks.empty.url)).text();
  const asset = html.match(/\/assets\/[^"]+\.js/)?.[0];
  expect(asset).toBeDefined();
  const script = await request.get(`${stacks.empty.url}${asset}`);
  expect(script.headers()["cache-control"]).toBe("public, max-age=31536000, immutable");
});
