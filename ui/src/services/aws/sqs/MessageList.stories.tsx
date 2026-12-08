import type { Meta, StoryObj } from "@storybook/react-vite";
import type { components } from "@/api/schema";
import { MessageList } from "./MessageList";

type Message = components["schemas"]["Message"];

const message = (n: number): Message => ({
  messageId: `3f1c2a6e-0000-4000-8000-${String(n).padStart(12, "0")}`,
  receiptHandle: `handle-${n}`,
  body: JSON.stringify({ order: n, items: ["a", "b"] }),
  attributes: { ApproximateReceiveCount: "1" },
  messageAttributes: n % 2 ? { source: { type: "String", value: "console" } } : {},
});

const meta = { component: MessageList, args: { onDelete: () => {} } } satisfies Meta<typeof MessageList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { messages: [message(1), message(2)] } };
export const Empty: Story = { args: { messages: [] } };
export const ManyItems: Story = { args: { messages: Array.from({ length: 10 }, (_, i) => message(i + 1)) } };
