import type { Meta, StoryObj } from "@storybook/react-vite";
import { StatusBadge } from "./StatusBadge";

const meta = { component: StatusBadge, args: { status: "ready" } } satisfies Meta<typeof StatusBadge>;
export default meta;
type Story = StoryObj<typeof meta>;

const All = () => (
  <div className="flex gap-2">
    {(["starting", "ready", "degraded", "failed", "stopped"] as const).map((status) => (
      <StatusBadge key={status} status={status} />
    ))}
  </div>
);

export const Ready: Story = {};
export const Every: Story = { render: All };
export const EveryDark: Story = { render: All, globals: { theme: "dark" } };
