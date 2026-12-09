import type { Meta, StoryObj } from "@storybook/react-vite";
import type { QueryClient } from "@tanstack/react-query";
import { failed, pending, seededClient, WithClient } from "@/testing/aws-stories";
import { awsKeys, type Subscription, type Topic } from "../api";
import { TopicPage } from "./TopicPage";

const topic: Topic = {
  name: "alerts",
  arn: "arn:aws:sns:us-east-1:000000000000:alerts",
  fifo: false,
  subscriptions: 2,
};
const subscription = (n: number): Subscription => ({
  arn: `${topic.arn}:${n}`,
  protocol: "sqs",
  endpoint: `arn:aws:sqs:us-east-1:000000000000:queue-${n}`,
});

const meta = { component: TopicPage, args: { topic: "alerts" } } satisfies Meta<typeof TopicPage>;
export default meta;
type Story = StoryObj<typeof meta>;

const withState =
  (state: (client: QueryClient) => void): Story["decorators"] =>
  (Story) => (
    <WithClient client={seededClient(state)}>
      <Story />
    </WithClient>
  );
const withTopic = (subscriptions: Subscription[], data: Topic = topic) =>
  withState((client) => {
    client.setQueryData(awsKeys.topics, [data]);
    client.setQueryData(awsKeys.subscriptions(data.name), subscriptions);
    client.setQueryData(awsKeys.queues, []);
  });

export const Default: Story = { decorators: withTopic([subscription(1), subscription(2)]) };
export const Empty: Story = { decorators: withTopic([]) };
export const Fifo: Story = {
  args: { topic: "orders.fifo" },
  decorators: withTopic([subscription(1)], { ...topic, name: "orders.fifo", fifo: true }),
};
export const ManyItems: Story = {
  decorators: withTopic(Array.from({ length: 60 }, (_, n) => subscription(n))),
};
export const Loading: Story = {
  decorators: withState((client) => {
    pending(awsKeys.topics)(client);
    pending(awsKeys.subscriptions("alerts"))(client);
    client.setQueryData(awsKeys.queues, []);
  }),
};
export const Failed: Story = {
  decorators: withState((client) => {
    failed(awsKeys.topics)(client);
    pending(awsKeys.subscriptions("alerts"))(client);
    client.setQueryData(awsKeys.queues, []);
  }),
};
