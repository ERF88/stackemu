import type { Meta, StoryObj } from "@storybook/react-vite";
import { activity } from "@/testing/fixtures";
import { ActivityFeed } from "./ActivityFeed";

const meta = { component: ActivityFeed, args: { items: activity } } satisfies Meta<typeof ActivityFeed>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Empty: Story = { args: { items: [] } };
export const Many: Story = {
  args: {
    items: Array.from({ length: 30 }, (_, i) => ({
      ...(activity[i % activity.length] as (typeof activity)[number]),
      at: `2026-12-07T21:${String(59 - i).padStart(2, "0")}:00Z`,
    })),
  },
};
export const PortugueseDark: Story = { globals: { theme: "dark", locale: "pt-BR" } };
