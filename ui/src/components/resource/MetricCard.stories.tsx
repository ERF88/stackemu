import type { Meta, StoryObj } from "@storybook/react-vite";
import { MetricCard } from "./MetricCard";

const meta = {
  component: MetricCard,
  args: { label: "Messages", value: 128, hint: "Visible in the queue" },
} satisfies Meta<typeof MetricCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const NoHint: Story = { args: { hint: undefined, value: "1.2 MB" } };
export const Dark: Story = { globals: { theme: "dark" } };
export const WithSparkline: Story = { args: { points: [3, 5, 4, 9, 7, 12, 10, 15] } };
