import type { Meta, StoryObj } from "@storybook/react-vite";
import { failed, pending, seededClient, WithClient } from "@/testing/aws-stories";
import { kafkaKeys, type TopicDetails } from "../api";
import { kafkaFixtures } from "../mocks";
import { TopicPage } from "./TopicPage";

const topic = kafkaFixtures.topicDetails("orders");

const meta = {
  component: TopicPage,
  args: { topic: "orders", tab: "overview", onTabChange: () => {} },
} satisfies Meta<typeof TopicPage>;
export default meta;
type Story = StoryObj<typeof meta>;

const withState =
  (state: (client: Parameters<ReturnType<typeof pending>>[0]) => void): Story["decorators"] =>
  (Story) => (
    <WithClient client={seededClient(state)}>
      <Story />
    </WithClient>
  );
const withTopic = (data: TopicDetails) =>
  withState((client) => client.setQueryData(kafkaKeys.topic(data.name), data));

export const Default: Story = { decorators: withTopic(topic) };
export const Empty: Story = {
  decorators: withTopic({
    ...topic,
    partitions: topic.partitions.map((p) => ({ ...p, endOffset: 0 })),
    groups: [],
  }),
};
export const Groups: Story = { args: { tab: "groups" }, decorators: withTopic(topic) };
export const NoGroups: Story = { args: { tab: "groups" }, decorators: withTopic({ ...topic, groups: [] }) };
export const Config: Story = { args: { tab: "config" }, decorators: withTopic(topic) };
export const ManyItems: Story = {
  decorators: withTopic({
    ...topic,
    partitions: Array.from({ length: 48 }, (_, partition) => ({
      partition,
      startOffset: 1_000 * partition,
      endOffset: 1_000_000 + 25_000 * partition,
      leader: 1,
    })),
    groups: Array.from({ length: 12 }, (_, i) => ({ group: `consumer-group-${i}`, lag: 1_500 * i })),
  }),
};
export const Loading: Story = { decorators: withState(pending(kafkaKeys.topic("orders"))) };
export const Failed: Story = { decorators: withState(failed(kafkaKeys.topic("orders"))) };
