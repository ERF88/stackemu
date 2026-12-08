import type { Meta, StoryObj } from "@storybook/react-vite";
import { StatusBadge } from "@/components/status/StatusBadge";
import { Button } from "@/components/ui/button";
import { ResourceHeader } from "./ResourceHeader";

const meta = {
  component: ResourceHeader,
  args: {
    breadcrumb: [
      { label: "AWS", to: "/services/aws" },
      { label: "S3", to: "/services/aws/s3" },
      { label: "uploads" },
    ],
    title: "uploads",
  },
} satisfies Meta<typeof ResourceHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithStatusAndActions: Story = {
  args: { status: <StatusBadge status="ready" />, actions: <Button variant="outline">Refresh</Button> },
};
export const Dark: Story = { ...WithStatusAndActions, globals: { theme: "dark" } };
