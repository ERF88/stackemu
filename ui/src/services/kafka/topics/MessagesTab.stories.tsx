import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { scripted } from "@/testing/scripted-event-source";
import { MessagesTab } from "./MessagesTab";
import type { KafkaMessage } from "./useTopicStream";

const text = (value: string) => ({ text: value, base64: false });
const message = (offset: number, extra: Partial<KafkaMessage> = {}): KafkaMessage => ({
  partition: offset % 3,
  offset,
  timestamp: new Date(Date.UTC(2026, 11, 9, 10, 0, offset % 60)).toISOString(),
  key: text(`order-${offset}`),
  value: text(JSON.stringify({ id: offset, status: "created", items: [1, 2] })),
  headers: [{ key: "trace-id", value: text(`abc-${offset}`) }],
  ...extra,
});

const meta = { component: MessagesTab, args: { topic: "orders" } } satisfies Meta<typeof MessagesTab>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { beforeEach: scripted([]) };
export const Live: Story = {
  beforeEach: scripted([
    [
      "messages",
      {
        omitted: 0,
        messages: [
          message(0),
          message(1, { key: null, value: null }),
          message(2, { key: { text: "AAEC", base64: true }, value: { text: "3q2+7w==", base64: true } }),
          message(3, { value: text("plain text value") }),
        ],
      },
    ],
  ]),
  play: async ({ canvas }) => {
    await expect(await canvas.findByText("tombstone")).toBeInTheDocument();
  },
};
export const Skipped: Story = {
  beforeEach: scripted([["messages", { omitted: 250, messages: [message(0)] }]]),
};
export const Failed: Story = {
  beforeEach: scripted([["failed", { title: "Not found", detail: "Topic orders not found" }]]),
};
export const ManyItems: Story = {
  beforeEach: scripted([
    ["messages", { omitted: 0, messages: Array.from({ length: 1000 }, (_, offset) => message(offset)) }],
  ]),
};
