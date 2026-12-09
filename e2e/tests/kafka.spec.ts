import { connect } from "node:net";
import { expect, type Page, test } from "@playwright/test";
import { docker } from "../docker";
import { stacks } from "../stacks";

const { url } = stacks.kafka;
const base = `${url}/services/kafka`;
// the fixture moves Kafka off its default 9092, so the advertised listener has to follow
const HOST_PORT = 29092;
const IMAGE = "apache/kafka:4.2.1@sha256:9916d60eca5d599550e2c320230808fda342124ba550bb4ac4ea8591803262a0";
const READY = { timeout: 90_000 };

// a cold broker can take most of READY to start, which Playwright's 30 s test timeout would cut short
test.describe.configure({ timeout: 120_000 });

const ready = async (page: Page, target: string) => {
  await page.goto(url);
  await expect(page.getByRole("article", { name: "Kafka" }).getByText("Ready", { exact: true })).toBeVisible(READY);
  if (target !== url) await page.goto(target);
};

/** The broker container StackEmu started for the fixture project. */
const kafkaContainer = () =>
  docker("ps", "-q", "--filter", "label=dev.stackemu.project=e2e-kafka", "--filter", "label=dev.stackemu.service=kafka");

test("declared topics appear with their partitions", async ({ page }) => {
  await ready(page, url);
  await expect(page.getByRole("region", { name: "Connection" }).getByText(`localhost:${HOST_PORT}`)).toBeVisible();
  await page.goto(base);
  await expect(page.getByRole("link", { name: /^orders\.created\s*3p$/ })).toBeVisible(READY);
  await expect(page.getByRole("link", { name: /^audit\s*1p$/ })).toBeVisible();
});

test("a produced message shows up live", async ({ page }) => {
  await ready(page, `${base}/topics/orders.created?tab=messages`);
  await expect(page.getByRole("status").getByText("● live")).toBeVisible();

  await page.getByRole("button", { name: "Produce", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Key", { exact: true }).fill("order-1");
  await dialog.getByLabel("Value", { exact: true }).fill('{"id":"order-1","total":42}');
  await dialog.getByRole("button", { name: "Add header" }).click();
  await dialog.getByLabel("Header key").fill("source");
  await dialog.getByLabel("Header value").fill("e2e");
  await dialog.getByRole("button", { name: "Send record" }).click();
  await expect(dialog.getByText(/^Produced to partition \d+ at offset \d+$/)).toBeVisible();
  await page.keyboard.press("Escape");

  // the expanded detail is a row of its own that also holds the key, so the record row is found by its state
  await page.getByRole("row", { name: /order-1/, expanded: false }).click();
  await expect(page.getByRole("row", { name: /order-1/, expanded: true })).toBeVisible();
  const detail = page.getByRole("treegrid").getByRole("gridcell").filter({ hasText: "Headers" });
  await expect(detail.getByText("source", { exact: true })).toBeVisible();
  await expect(detail.getByText("e2e", { exact: true })).toBeVisible();
  // the compact value comes back pretty-printed
  await expect(detail.getByText('"total": 42')).toBeVisible();
});

test("a consumer group shows its lag", async ({ page }) => {
  await ready(page, url);
  for (const n of [1, 2, 3]) {
    const sent = await page.request.post(`${url}/api/v1/services/kafka/topics/audit/messages`, {
      data: { key: `a${n}`, value: `audit ${n}`, headers: [] },
    });
    expect(sent.ok()).toBe(true);
  }
  // one record per poll, so the offset the consumer commits on close is the one record it read
  docker(
    "exec", kafkaContainer(),
    "/opt/kafka/bin/kafka-console-consumer.sh", "--bootstrap-server", "kafka:19092",
    "--topic", "audit", "--group", "e2e-readers", "--from-beginning", "--max-messages", "1",
    "--consumer-property", "max.poll.records=1", "--timeout-ms", "60000",
  );

  await page.goto(`${base}/groups/e2e-readers`);
  const offsets = page.getByRole("row", { name: "0 1 3 2" });
  await expect(offsets).toBeVisible();

  await page.getByRole("button", { name: "Reset offsets" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Latest", { exact: true }).check();
  await dialog.getByLabel("Type e2e-readers to confirm").fill("e2e-readers");
  await dialog.getByRole("button", { name: "Reset offsets" }).click();
  await expect(page.getByRole("row", { name: "0 3 3 0" })).toBeVisible();
});

test("an application on the host reaches Kafka on the overridden port", async ({ page }) => {
  await ready(page, url);
  await new Promise<void>((done, fail) => {
    const socket = connect(HOST_PORT, "localhost", () => {
      socket.end();
      done();
    });
    socket.on("error", fail);
  });
  // a full metadata round trip: the client bootstraps on the host port, then reconnects to the advertised listener
  const versions = docker(
    "run", "--rm", "--network", "host", IMAGE,
    "/opt/kafka/bin/kafka-broker-api-versions.sh", "--bootstrap-server", `localhost:${HOST_PORT}`,
  );
  expect(versions).toContain(`localhost:${HOST_PORT} (id: 1`);
});
