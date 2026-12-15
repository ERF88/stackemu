import { connect } from "node:net";
import { expect, type Page, test } from "@playwright/test";
import { docker } from "../docker";
import { stacks } from "../stacks";

const { url } = stacks.rabbitmq;
const base = `${url}/services/rabbitmq`;
const API = `${url}/api/v1/services/rabbitmq`;
// the fixture moves RabbitMQ off its default 5672
const HOST_PORT = 35672;
const READY = { timeout: 90_000 };
// statistics refresh every 5 s on the broker, and again on the page's own poll
const STATS = { timeout: 30_000 };

// a cold broker can take most of READY to start, which Playwright's 30 s test timeout would cut short
test.describe.configure({ timeout: 120_000 });

const ready = async (page: Page, target: string) => {
  await page.goto(url);
  await expect(page.getByRole("article", { name: "RabbitMQ" }).getByText("Ready", { exact: true })).toBeVisible(READY);
  if (target !== url) await page.goto(target);
};

/** The Ready card's number on a queue's overview. */
const readyCount = (page: Page) => page.getByText("Ready", { exact: true }).locator("xpath=following-sibling::span[1]");

/** Starts from an empty queue: the stack can be reused between runs. */
const purge = async (page: Page, queue: string) => {
  const purged = await page.request.delete(`${API}/queues/${queue}/messages`);
  expect(purged.ok()).toBe(true);
};

test("declared resources appear with their bindings", async ({ page }) => {
  await ready(page, url);
  const connection = page.getByRole("region", { name: "Connection" });
  await expect(connection.getByText(String(HOST_PORT), { exact: true })).toBeVisible();
  await page.goto(base);
  await expect(page.getByRole("link", { name: /^orders\.process/ })).toBeVisible(READY);
  await expect(page.getByRole("link", { name: /^orders\.audit/ })).toBeVisible();

  await page.getByRole("link", { name: /^orders\.process/ }).click();
  await page.getByRole("tab", { name: "Bindings" }).click();
  const binding = page.getByRole("row").filter({ has: page.getByRole("cell", { name: "order.*.created", exact: true }) });
  await expect(binding.getByRole("cell", { name: "orders", exact: true })).toBeVisible();
});

test("a published message can be read and stays in the queue", async ({ page }) => {
  await ready(page, url);
  await purge(page, "orders.process");
  await page.goto(`${base}/exchanges/orders`);

  await page.getByRole("button", { name: "Publish", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Routing key", { exact: true }).fill("order.br.created");
  await dialog.getByLabel("Payload").fill('{"id":"e2e","total":42}');
  await dialog.getByRole("button", { name: "Add header" }).click();
  await dialog.getByLabel("Header 1 key").fill("source");
  await dialog.getByLabel("Header 1 value").fill("e2e");
  await dialog.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(dialog.getByText("Routed to at least one queue")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.goto(`${base}/queues/orders.process?tab=overview`);
  await expect(readyCount(page)).toHaveText("1", STATS);

  await page.getByRole("tab", { name: "Messages" }).click();
  await page.getByRole("button", { name: "Get messages" }).click();
  const message = page.getByRole("button", { name: /order\.br\.created/ });
  await message.click();
  const detail = page.getByRole("listitem").filter({ has: message });
  await expect(detail.getByText("source", { exact: true })).toBeVisible();
  await expect(detail.getByText("e2e", { exact: true })).toBeVisible();
  // the compact payload comes back pretty-printed
  await expect(detail.getByText('"total": 42')).toBeVisible();

  // reading again finds the message again, marked redelivered: nothing was consumed
  await page.getByRole("button", { name: "Get messages" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "redelivered" })).toHaveCount(1);

  await page.getByRole("tab", { name: "Overview" }).click();
  await expect(readyCount(page)).toHaveText("1", STATS);
});

test("purging empties the queue", async ({ page }) => {
  await ready(page, url);
  await purge(page, "orders.process");
  const sent = await page.request.post(`${API}/exchanges/orders/publish`, {
    data: { routingKey: "order.us.created", payload: "to purge", headers: {}, properties: {} },
  });
  expect((await sent.json()).routed).toBe(true);

  await page.goto(`${base}/queues/orders.process?tab=overview`);
  await expect(readyCount(page)).toHaveText("1", STATS);
  await page.getByRole("button", { name: "Purge", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Purge queue" }).click();
  await expect(readyCount(page)).toHaveText("0", STATS);
});

test("only the AMQP port reaches the host", async ({ page }) => {
  await ready(page, url);
  const container = docker(
    "ps", "-q", "--filter", "label=dev.stackemu.project=e2e-rabbitmq", "--filter", "label=dev.stackemu.service=rabbitmq",
  );
  const lines = docker("port", container).split("\n").map((line) => line.trim()).filter(Boolean);
  expect(lines.length).toBeGreaterThan(0);
  // every binding (IPv4 and IPv6) is the AMQP port on the overridden host port; the management port has none
  for (const line of lines) expect(line).toMatch(new RegExp(`^5672/tcp -> .+:${HOST_PORT}$`));

  // the AMQP 0-9-1 protocol header gets a method frame back: Connection.Start
  const first = await new Promise<number>((done, fail) => {
    const socket = connect(HOST_PORT, "localhost", () => socket.write(Buffer.from("AMQP\x00\x00\x09\x01", "latin1")));
    socket.once("data", (data) => {
      socket.destroy();
      done(data[0] ?? -1);
    });
    socket.once("error", fail);
  });
  expect(first).toBe(1);
});
