import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { seededClient, WithClient } from "@/testing/aws-stories";
import type { PeekedMessage } from "../api";

import { MessagesTab } from "./MessagesTab";

const message = (i: number, extra: Partial<PeekedMessage> = {}): PeekedMessage => ({
  exchange: i % 2 ? "events" : "amq.default",
  routingKey: i % 2 ? "invoice.paid" : "invoices",
  redelivered: i % 3 === 0,
  payload: { text: JSON.stringify({ id: i, status: "paid", items: [1, 2] }), base64: false },
  payloadBytes: 40,
  truncated: false,
  headers: { "trace-id": `abc-${i}` },
  properties: { contentType: "application/json", priority: 5 },
  ...extra,
});

/** Stubs fetch for a run, so no request leaves the page, and puts the real one back afterwards. */
const withFetch = (answer: () => Promise<Response>, run: () => Promise<void>) => async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = answer;
  try {
    await run();
  } finally {
    globalThis.fetch = realFetch;
  }
};
const getMessages = async () => {
  const page = within(document.body);
  await userEvent.click(await page.findByRole("button", { name: "Get messages" }));
  return page;
};

const meta = {
  component: MessagesTab,
  args: { queue: "invoices" },
  decorators: [
    (Story) => (
      <WithClient client={seededClient(() => {})}>
        <Story />
      </WithClient>
    ),
  ],
} satisfies Meta<typeof MessagesTab>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Before reading: the warning, and nothing fetched. */
export const Idle: Story = {};
export const Many: Story = {
  play: withFetch(
    async () =>
      Response.json([
        ...Array.from({ length: 12 }, (_, i) => message(i)),
        message(12, { payload: { text: "AAECAwQ=", base64: true }, payloadBytes: 5 }),
        message(13, {
          payload: { text: "x".repeat(300), base64: false },
          payloadBytes: 61_440,
          truncated: true,
        }),
        message(14, { headers: {}, properties: {} }),
      ]),
    async () => {
      const page = await getMessages();
      await waitFor(() =>
        expect(page.getAllByRole("button", { name: /invoice/ }).length).toBeGreaterThan(10),
      );
      await userEvent.click(page.getAllByRole("button", { name: /invoice\.paid/ })[0] as HTMLElement);
    },
  ),
};
export const Empty: Story = {
  play: withFetch(
    async () => Response.json([]),
    async () => {
      const page = await getMessages();
      await page.findByText("The queue has no messages.");
    },
  ),
};
export const Loading: Story = {
  play: withFetch(
    () => new Promise<Response>(() => {}),
    async () => {
      const page = await getMessages();
      await waitFor(() => expect(page.getByRole("button", { name: "Get messages" })).toBeDisabled());
    },
  ),
};
export const Failed: Story = {
  play: withFetch(
    async () =>
      Response.json(
        {
          type: "urn:stackemu:problem:service-unreachable",
          title: "service-unreachable",
          status: 503,
          detail: "RabbitMQ did not answer in time",
        },
        { status: 503, headers: { "Content-Type": "application/problem+json" } },
      ),
    async () => {
      const page = await getMessages();
      await waitFor(() =>
        expect(page.getByRole("alert")).toHaveTextContent("RabbitMQ did not answer in time"),
      );
    },
  ),
};
export const Dark: Story = { ...Idle, globals: { theme: "dark" } };
