import type { Meta, StoryObj } from "@storybook/react-vite";
import { awsKeys, type Queue } from "../api";
import { failed, pending, seededClient, WithClient } from "../s3/stories-support";
import { QueuePage } from "./QueuePage";

const queue: Queue = {
  name: "jobs",
  url: "http://localhost:4566/000000000000/jobs",
  fifo: false,
  messages: 3,
  inFlight: 1,
  delayed: 0,
  attributes: { VisibilityTimeout: "30", DelaySeconds: "0", MessageRetentionPeriod: "345600" },
};

const meta = { component: QueuePage, args: { queue: "jobs" } } satisfies Meta<typeof QueuePage>;
export default meta;
type Story = StoryObj<typeof meta>;

const withState =
  (state: (client: Parameters<ReturnType<typeof pending>>[0]) => void): Story["decorators"] =>
  (Story) => (
    <WithClient client={seededClient(state)}>
      <Story />
    </WithClient>
  );
const withQueue = (data: Queue, name = data.name) =>
  withState((client) => client.setQueryData(awsKeys.queue(name), data));

export const Default: Story = { decorators: withQueue(queue) };
export const Empty: Story = {
  decorators: withQueue({ ...queue, messages: 0, inFlight: 0 }),
};
export const WithDeadLetter: Story = {
  decorators: withQueue({ ...queue, deadLetter: { queueName: "jobs-dlq", maxReceiveCount: 5 } }),
};
export const Fifo: Story = {
  args: { queue: "orders.fifo" },
  decorators: withQueue({ ...queue, name: "orders.fifo", fifo: true }),
};
export const ManyItems: Story = {
  decorators: withQueue({ ...queue, messages: 1_250_000, inFlight: 4_321, delayed: 987 }),
};
export const Loading: Story = { decorators: withState(pending(awsKeys.queue("jobs"))) };
export const Failed: Story = { decorators: withState(failed(awsKeys.queue("jobs"))) };
