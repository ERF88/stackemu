import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@/components/ui/button";
import { EmptyState } from "./EmptyState";

const meta = {
  component: EmptyState,
  args: { title: "No services yet", description: "Add a service to stackemu.yaml and reload." },
} satisfies Meta<typeof EmptyState>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithAction: Story = { args: { action: <Button>Reload</Button> } };
export const Dark: Story = { args: { action: <Button>Reload</Button> }, globals: { theme: "dark" } };
