import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { PayloadEditor } from "./PayloadEditor";

const meta = {
  component: PayloadEditor,
  args: { value: '{"orderId":42}', language: "json", label: "Message body", onChange: () => {} },
  render: (args) => {
    const [value, setValue] = useState(args.value);
    return <PayloadEditor {...args} value={value} onChange={setValue} />;
  },
} satisfies Meta<typeof PayloadEditor>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Json: Story = {};
export const InvalidJson: Story = { args: { value: '{"orderId": ' } };
export const Xml: Story = { args: { value: "<order><id>42</id></order>", language: "xml" } };
export const Text: Story = { args: { value: "plain text", language: "text" } };
export const Dark: Story = { globals: { theme: "dark" } };
