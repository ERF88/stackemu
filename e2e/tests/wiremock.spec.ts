import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { stacks } from "../stacks";

const { url } = stacks.wiremock;
const base = `${url}/services/wiremock`;
const API = `${url}/api/v1/services/wiremock`;
// the fixture moves WireMock off its default 8089
const MOCKS = "http://localhost:38089";
const READY = { timeout: 90_000 };
const MISSING = "/missing?x=1";

// the tests build on each other: the mock one creates is edited, exported and deleted by the next ones
test.describe.configure({ mode: "serial", timeout: 120_000 });

const ready = async (page: Page, target: string) => {
  await page.goto(url);
  await expect(page.getByRole("article", { name: "WireMock" }).getByText("Ready", { exact: true })).toBeVisible(READY);
  if (target !== url) await page.goto(target);
};

/** The journal row of a request, found by its URL. */
const row = (page: Page, path: string) =>
  page.getByRole("row").filter({ has: page.getByRole("link", { name: path, exact: true }) });

test.beforeAll(async ({ request }) => {
  // the stack can be reused between runs: leave no mock of an earlier run behind
  const response = await request.get(`${API}/mocks`);
  if (response.ok())
    for (const mock of (await response.json()) as { id: string; url: string }[])
      if (mock.url === MISSING) await request.delete(`${API}/mocks/${mock.id}`);
});

test("the declared folder is imported", async ({ page }) => {
  await ready(page, url);
  await expect(page.getByRole("region", { name: "Connection" }).getByText(MOCKS, { exact: true })).toBeVisible();

  await page.goto(base);
  await expect(page.getByRole("link", { name: /^Hello/ })).toBeVisible(READY);
  await page.getByRole("link", { name: /^Hello/ }).click();
  await expect(page.getByText("From the project folder", { exact: true })).toBeVisible();

  const answer = await page.request.get(`${MOCKS}/hello`);
  expect(answer.status()).toBe(200);
  expect(await answer.json()).toEqual({ message: "Hello from WireMock" });
});

test("requests appear live and unmatched ones stand out", async ({ page }) => {
  // cleared before the page opens, so only what this test sends is in the journal
  const cleared = await page.request.delete(`${API}/requests`);
  expect(cleared.ok()).toBe(true);
  await ready(page, base);
  await expect(page.getByRole("status").getByText("● live")).toBeVisible();

  await page.request.get(`${MOCKS}/hello`);
  await page.request.get(`${MOCKS}${MISSING}`);
  // no reload: the stream delivers both
  await expect(row(page, "/hello")).toBeVisible();
  await expect(row(page, MISSING)).toBeVisible();
  await expect(row(page, MISSING).getByText("No match")).toBeVisible();
  await expect(row(page, "/hello").getByText("Matched")).toBeVisible();

  await page.getByRole("switch", { name: "Only unmatched" }).check();
  await expect(row(page, MISSING)).toBeVisible();
  await expect(row(page, "/hello")).toHaveCount(0);
});

test("a mock created from an unmatched request answers it", async ({ page }) => {
  await ready(page, base);
  await expect(row(page, MISSING)).toBeVisible();
  await row(page, MISSING).getByRole("link", { name: "Create mock" }).click();

  await expect(page.getByLabel("Method", { exact: true })).toHaveValue("GET");
  await expect(page.getByLabel("URL", { exact: true })).toHaveValue(MISSING);
  await page.getByLabel("Status", { exact: true }).fill("201");
  await page.getByLabel("Body", { exact: true }).fill('{"ok":true}');
  await page.getByRole("button", { name: "Create", exact: true }).click();

  await expect(page.getByRole("heading", { name: `GET ${MISSING}` })).toBeVisible();
  const answer = await page.request.get(`${MOCKS}${MISSING}`);
  expect(answer.status()).toBe(201);
  expect(await answer.json()).toEqual({ ok: true });

  // the journal shows the new request as matched, linking to the mock
  await page.goto(base);
  const matched = page.getByRole("row").filter({ has: page.getByRole("link", { name: MISSING, exact: true }) }).filter({ hasText: "Matched" });
  await expect(matched).toHaveCount(1);
  await matched.getByRole("link", { name: MISSING, exact: true }).click();
  await page.getByRole("link", { name: `GET ${MISSING}` }).last().click();
  await expect(page.getByRole("heading", { name: `GET ${MISSING}` })).toBeVisible();
});

test("editing through the form keeps the JSON-only fields", async ({ page }) => {
  await ready(page, base);
  await page.getByRole("link", { name: new RegExp(`^GET ${MISSING.replace("?", "\\?")}`) }).click();
  const id = new URL(page.url()).pathname.split("/").pop();

  await page.getByRole("tab", { name: "JSON" }).click();
  const mapping = await (await page.request.get(`${API}/mocks/${id}`)).json();
  await page.getByLabel("Mock JSON", { exact: true }).fill(JSON.stringify({ ...mapping, response: { ...mapping.response, fixedDelayMilliseconds: 10 } }));
  await page.getByRole("tab", { name: "Form" }).click();
  await expect(page.getByText(/This mock also uses .*fixedDelayMilliseconds/)).toBeVisible();
  await page.getByLabel("Status", { exact: true }).fill("202");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").getByText("Saved")).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Status", { exact: true })).toHaveValue("202");
  await page.getByRole("tab", { name: "JSON" }).click();
  await expect(page.getByLabel("Mock JSON", { exact: true })).toContainText('"fixedDelayMilliseconds": 10');
  const stored = await (await page.request.get(`${API}/mocks/${id}`)).json();
  expect(stored.response.fixedDelayMilliseconds).toBe(10);
  expect(stored.response.status).toBe(202);
});

test("export downloads every mock and delete removes one", async ({ page }) => {
  await ready(page, base);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("wiremock-mappings.json");
  const exported = JSON.parse(readFileSync((await file.path()) as string, "utf8")) as {
    mappings: { name?: string; request: { url?: string; urlPath?: string } }[];
  };
  expect(exported.mappings.some((m) => m.name === "Hello")).toBe(true);
  expect(exported.mappings.some((m) => m.request.url === MISSING)).toBe(true);

  await page.getByRole("link", { name: new RegExp(`^GET ${MISSING.replace("?", "\\?")}`) }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete mock" }).click();
  await expect(page).toHaveURL(base);
  await expect(page.getByRole("link", { name: new RegExp(`^GET ${MISSING.replace("?", "\\?")}`) })).toHaveCount(0);
  expect((await page.request.get(`${MOCKS}${MISSING}`)).status()).toBe(404);
});
