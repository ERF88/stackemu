import type { Meta, StoryObj } from "@storybook/react-vite";
import { PayloadViewer } from "./PayloadViewer";

const meta = {
  component: PayloadViewer,
  args: { value: '{"orderId":42,"items":[{"sku":"a1","qty":2}]}', language: "json" },
} satisfies Meta<typeof PayloadViewer>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Json: Story = {};
export const InvalidJson: Story = { args: { value: "{not json" } };
export const Xml: Story = { args: { value: "<order><id>42</id></order>", language: "xml" } };
export const Text: Story = { args: { value: "plain message body", language: "text" } };
export const Dark: Story = { globals: { theme: "dark" } };
