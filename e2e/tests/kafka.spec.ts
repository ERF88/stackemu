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
const API = `${url}/api/v1/services/kafka`;
const KAFKA_BIN = "/opt/kafka/bin";

// the stack can be reused between runs, so everything a test writes is named after this run
const run = Date.now().toString(36);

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

/** Creates a one-partition topic for the test and removes it afterwards, even when the test fails. */
const withTopic = async (page: Page, name: string, body: () => Promise<void>) => {
  const created = await page.request.post(`${API}/topics`, { data: { name, partitions: 1 } });
  expect(created.ok()).toBe(true);
  try {
    await body();
  } finally {
    const removed = await page.request.delete(`${API}/topics/${name}`);
    expect(removed.ok()).toBe(true);
  }
};

test("declared topics appear with their partitions", async ({ page }) => {
  await ready(page, url);
  await expect(page.getByRole("region", { name: "Connection" }).getByText(`localhost:${HOST_PORT}`)).toBeVisible();
  await page.goto(base);
  await expect(page.getByRole("link", { name: /^orders\.created\s*3p$/ })).toBeVisible(READY);
  await expect(page.getByRole("link", { name: /^audit\s*1p$/ })).toBeVisible();
});

test("a produced message shows up live", async ({ page }) => {
  const key = `order-${run}`;
  await ready(page, `${base}/topics/orders.created?tab=messages`);
  await expect(page.getByRole("status").getByText("● live")).toBeVisible();

  await page.getByRole("button", { name: "Produce", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Key", { exact: true }).fill(key);
  await dialog.getByLabel("Value", { exact: true }).fill(`{"id":"${key}","total":42}`);
  await dialog.getByRole("button", { name: "Add header" }).click();
  await dialog.getByLabel("Header 1 key").fill("source");
  await dialog.getByLabel("Header 1 value").fill("e2e");
  await dialog.getByRole("button", { name: "Send record" }).click();
  await expect(dialog.getByText(/^Produced to partition \d+ at offset \d+$/)).toBeVisible();
  await page.keyboard.press("Escape");

  // the expanded detail is a row of its own that also holds the key, so the record row is found by its state
  const record = (expanded: boolean) =>
    page.getByRole("row", { expanded }).filter({ has: page.getByText(key, { exact: true }) });
  await record(false).click();
  await expect(record(true)).toBeVisible();
  const detail = page.getByRole("treegrid").getByRole("gridcell").filter({ hasText: "Headers" });
  await expect(detail.getByText("source", { exact: true })).toBeVisible();
  await expect(detail.getByText("e2e", { exact: true })).toBeVisible();
  // the compact value comes back pretty-printed
  await expect(detail.getByText('"total": 42')).toBeVisible();
});

test("a consumer group shows its lag", async ({ page }) => {
  const topic = `lag-${run}`;
  const group = `readers-${run}`;
  await ready(page, url);
  await withTopic(page, topic, async () => {
    for (const n of [1, 2, 3]) {
      const sent = await page.request.post(`${API}/topics/${topic}/messages`, {
        data: { key: `a${n}`, value: `audit ${n}`, headers: [] },
      });
      expect(sent.ok()).toBe(true);
    }
    // one record per poll, so the offset the consumer commits on close is the one record it read
    docker(
      "exec", kafkaContainer(),
      `${KAFKA_BIN}/kafka-console-consumer.sh`, "--bootstrap-server", "kafka:19092",
      "--topic", topic, "--group", group, "--from-beginning", "--max-messages", "1",
      "--consumer-property", "max.poll.records=1", "--timeout-ms", "60000",
    );

    await page.goto(`${base}/groups/${group}`);
    // the topic has one partition, so its offsets are the only row with cells: partition, committed, end, lag
    const offsets = page.getByRole("row").filter({ has: page.getByRole("cell") });
    await expect(offsets.getByRole("cell")).toHaveText(["0", "1", "3", "2"]);

    await page.getByRole("button", { name: "Reset offsets" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Latest", { exact: true }).check();
    await dialog.getByLabel(`Type ${group} to confirm`).fill(group);
    await dialog.getByRole("button", { name: "Reset offsets" }).click();
    await expect(offsets.getByRole("cell")).toHaveText(["0", "3", "3", "0"]);
  });
  // the stack is reused between runs and the platform has no way to delete a group, so the tool does
  docker(
    "exec", kafkaContainer(),
    `${KAFKA_BIN}/kafka-consumer-groups.sh`, "--bootstrap-server", "kafka:19092", "--delete", "--group", group,
  );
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

test("an application on the host produces and consumes through the overridden port", async ({ page }) => {
  const topic = `host-${run}`;
  const bootstrap = `localhost:${HOST_PORT}`;
  await ready(page, url);
  await withTopic(page, topic, async () => {
    // the tools run on the host network, like an application outside Docker would
    docker(
      "run", "--rm", "--network", "host", IMAGE,
      "sh", "-c",
      `echo host-key:host-value | ${KAFKA_BIN}/kafka-console-producer.sh --bootstrap-server ${bootstrap} --topic ${topic} --property parse.key=true --property key.separator=:`,
    );
    const consumed = docker(
      "run", "--rm", "--network", "host", IMAGE,
      `${KAFKA_BIN}/kafka-console-consumer.sh`, "--bootstrap-server", bootstrap,
      "--topic", topic, "--from-beginning", "--max-messages", "1", "--timeout-ms", "60000",
      "--property", "print.key=true",
    );
    expect(consumed).toContain("host-key\thost-value");
  });
});
