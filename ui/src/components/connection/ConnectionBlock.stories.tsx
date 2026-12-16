import type { Meta, StoryObj } from "@storybook/react-vite";
import { connections } from "@/testing/fixtures";
import { ConnectionBlock } from "./ConnectionBlock";

const rabbit = {
  title: "RabbitMQ",
  connections: [
    { key: "rabbitmq.host", label: "Host", value: "localhost" },
    { key: "rabbitmq.port", label: "Port", value: "5672" },
  ],
};

const meta = {
  component: ConnectionBlock,
  args: { groups: [{ title: "AWS", connections }, rabbit] },
} satisfies Meta<typeof ConnectionBlock>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Single: Story = { args: { groups: [{ title: "AWS", connections: connections.slice(0, 1) }] } };
export const Dark: Story = { globals: { theme: "dark" } };
