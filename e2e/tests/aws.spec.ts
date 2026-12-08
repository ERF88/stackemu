import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { stacks } from "../stacks";

const base = `${stacks.aws.url}/services/aws`;
const READY = { timeout: 90_000 };

test.beforeEach(async ({ page }) => {
  await page.goto(stacks.aws.url);
  await expect(page.getByRole("article", { name: "AWS" }).getByText("Ready", { exact: true })).toBeVisible(READY);
});

const confirm = (page: Page, label: string) =>
  page.getByRole("dialog").getByRole("button", { name: label, exact: true }).click();

test("declared resources appear in the AWS console", async ({ page }) => {
  await expect(page.getByRole("region", { name: "Connection" }).getByText("Endpoint")).toBeVisible();
  await expect(page.getByRole("region", { name: "Connection" }).getByText(/^http:\/\/.+:4566$/)).toBeVisible();
  await page.goto(base);
  for (const name of ["uploads", "orders.fifo", "events", "notifications", "customers"]) {
    await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
  }
});

test("S3: upload, preview, download and delete a file with an awkward name", async ({ page }) => {
  const name = "2026 Q4 ünï+%.json";
  await page.goto(`${base}/s3/uploads?prefix=reports/`);
  await page.getByLabel("Upload files").setInputFiles({
    name,
    mimeType: "application/json",
    buffer: Buffer.from('{"quarter":"Q4","total":42}'),
  });
  await page.getByRole("link", { name, exact: true }).click();
  const panel = page.getByRole("complementary", { name: `reports/${name}` });
  await expect(panel.getByText('"quarter"')).toBeVisible();

  const href = await panel.getByRole("link", { name: "Download" }).getAttribute("href");
  const download = await page.request.get(new URL(href ?? "", page.url()).href);
  expect(download.headers()["content-disposition"]).toMatch(/^attachment/);
  expect(await download.text()).toBe('{"quarter":"Q4","total":42}');

  await panel.getByRole("button", { name: "Delete", exact: true }).click();
  await confirm(page, "Delete");
  await expect(page.getByRole("link", { name, exact: true })).toHaveCount(0);
});

test("SNS to SQS: a published message arrives in the subscribed queue", async ({ page }) => {
  await page.goto(`${base}/sns/notifications`);
  await page.getByLabel("Message", { exact: true }).fill("order shipped e2e");
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText(/^Published message/)).toBeVisible();

  await page.goto(`${base}/sqs/events`);
  await page.getByRole("button", { name: "Peek" }).click();
  await expect(page.getByText("order shipped e2e")).toBeVisible();
});

test("SQS FIFO: send needs a group id, then receive and delete", async ({ page }) => {
  await page.goto(`${base}/sqs/orders.fifo`);
  await page.getByRole("tab", { name: "Send" }).click();
  await page.getByLabel("Message body").fill("fifo hello");
  const send = page.getByRole("button", { name: "Send message" });
  await expect(send).toBeDisabled();
  await page.getByLabel("Message group ID").fill("g1");
  await page.getByLabel("Deduplication ID").fill("d1");
  await send.click();
  await expect(page.getByText(/^Sent message/)).toBeVisible();

  await page.getByRole("tab", { name: "Messages" }).click();
  await page.getByRole("button", { name: "Receive" }).click();
  await expect(page.getByText("fifo hello")).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("No messages to show.")).toBeVisible();
});

test("DynamoDB: create, edit and delete an item with a string set", async ({ page }) => {
  await page.goto(`${base}/dynamodb/customers`);
  await page.getByRole("button", { name: "New item" }).click();
  await page
    .getByRole("dialog")
    .getByLabel("Item")
    .fill('{"id":"c1","createdAt":1,"tags":{"$stringSet":["a","b"]},"balance":12345678901234567890.123}');
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  const row = page.getByRole("row", { name: /c1/ });
  await expect(row).toContainText("$stringSet");
  await expect(row).toContainText("12345678901234567890.123");

  await row.getByRole("button", { name: "Edit" }).click();
  await page
    .getByRole("dialog")
    .getByLabel("Item")
    .fill('{"id":"c1","createdAt":1,"tags":{"$stringSet":["a","b","vip"]}}');
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(row).toContainText("vip");

  await row.getByRole("button", { name: "Delete", exact: true }).click();
  await confirm(page, "Delete item");
  await expect(page.getByRole("row", { name: /c1/ })).toHaveCount(0);
});

// Runs last: it edits the fixture mounted into the container and always restores it.
test("removing aws from stackemu.yaml removes it from the rail after reload", async ({ page }) => {
  const file = resolve("fixtures/aws/stackemu.yaml");
  const original = readFileSync(file, "utf8");
  try {
    writeFileSync(file, "version: 1\nproject: shop\n");
    await page.getByRole("button", { name: "Reload configuration" }).click();
    await expect(page.getByRole("navigation", { name: "Services" }).getByRole("link", { name: "AWS" })).toHaveCount(0);
  } finally {
    writeFileSync(file, original);
  }
});
