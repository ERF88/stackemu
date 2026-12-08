import type { Meta, StoryObj } from "@storybook/react-vite";
import { connections } from "@/testing/fixtures";
import { ConnectionBlock } from "./ConnectionBlock";

const meta = { component: ConnectionBlock, args: { connections } } satisfies Meta<typeof ConnectionBlock>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Single: Story = { args: { connections: connections.slice(0, 1) } };
export const Dark: Story = { globals: { theme: "dark" } };
