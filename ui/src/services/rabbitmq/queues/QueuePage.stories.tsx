import type { Meta, StoryObj } from "@storybook/react-vite";
import { failed, pending, seededClient, WithClient } from "@/testing/aws-stories";
import { type QueueDetails, rabbitKeys } from "../api";
import { rabbitFixtures } from "../mocks";
import { QueuePage } from "./QueuePage";

const queue = rabbitFixtures.queueDetails("invoices");

const meta = {
  component: QueuePage,
  args: { queue: "invoices", tab: "overview", onTabChange: () => {} },
} satisfies Meta<typeof QueuePage>;
export default meta;
type Story = StoryObj<typeof meta>;

const withState =
  (state: (client: Parameters<ReturnType<typeof pending>>[0]) => void): Story["decorators"] =>
  (Story) => (
    <WithClient client={seededClient(state)}>
      <Story />
    </WithClient>
  );
const withQueue = (data: QueueDetails) =>
  withState((client) => {
    client.setQueryData(rabbitKeys.queue(data.summary.name), data);
    client.setQueryData(rabbitKeys.queues, rabbitFixtures.queues);
    client.setQueryData(rabbitKeys.exchanges, rabbitFixtures.exchanges);
  });

export const Default: Story = { decorators: withQueue(queue) };
export const Empty: Story = {
  decorators: withQueue({
    ...queue,
    summary: { ...queue.summary, ready: 0, consumers: 0, publishRate: 0, deliverRate: 0 },
    arguments: {},
    bindings: [],
  }),
};
export const Messages: Story = { args: { tab: "messages" }, decorators: withQueue(queue) };
export const Bindings: Story = { args: { tab: "bindings" }, decorators: withQueue(queue) };
export const NoBindings: Story = {
  args: { tab: "bindings" },
  decorators: withQueue({ ...queue, bindings: [] }),
};
export const ManyItems: Story = {
  args: { tab: "bindings" },
  decorators: withQueue({
    ...queue,
    summary: { ...queue.summary, ready: 1_250_000, unacknowledged: 4_800, consumers: 32 },
    arguments: { "x-queue-type": "quorum", "x-max-length": 100_000, "x-message-ttl": 60_000 },
    bindings: Array.from({ length: 24 }, (_, i) => ({
      exchange: "events",
      queue: "invoices",
      routingKey: `invoice.region-${i}.#`,
      propertiesKey: `invoice.region-${i}.#`,
    })),
  }),
};
export const Loading: Story = { decorators: withState(pending(rabbitKeys.queue("invoices"))) };
export const Failed: Story = { decorators: withState(failed(rabbitKeys.queue("invoices"))) };
