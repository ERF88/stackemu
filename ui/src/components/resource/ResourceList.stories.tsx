import type { Meta, StoryObj } from "@storybook/react-vite";
import { Badge } from "@/components/ui/badge";
import { ResourceList } from "./ResourceList";

const many = Array.from({ length: 40 }, (_, i) => ({
  id: `bucket-${i}`,
  label: `bucket-${i}`,
  to: `/buckets/bucket-${i}`,
}));

const meta = {
  component: ResourceList,
  args: {
    filterLabel: "Filter resources",
    groups: [
      {
        id: "buckets",
        label: "Buckets",
        create: { label: "Create bucket", onClick: () => {} },
        items: [
          { id: "uploads", label: "uploads", to: "/buckets/uploads", badge: <Badge>12</Badge> },
          { id: "logs", label: "logs", to: "/buckets/logs" },
        ],
      },
      { id: "queues", label: "Queues", items: [{ id: "jobs", label: "jobs", to: "/queues/jobs" }] },
    ],
  },
} satisfies Meta<typeof ResourceList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Empty: Story = { args: { groups: [{ id: "buckets", label: "Buckets", items: [] }] } };
export const Loading: Story = { args: { loading: true } };
export const Failed: Story = { args: { error: "Could not list resources" } };
export const ManyItems: Story = { args: { groups: [{ id: "buckets", label: "Buckets", items: many }] } };
export const Dark: Story = { globals: { theme: "dark" } };
