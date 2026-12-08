import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@/components/ui/button";
import { ErrorState } from "./ErrorState";

const meta = {
  component: ErrorState,
  args: {
    title: "Docker is unavailable",
    cause:
      "permission denied on /var/run/docker.sock; start StackEmu with -v /var/run/docker.sock:/var/run/docker.sock",
  },
} satisfies Meta<typeof ErrorState>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithAction: Story = { args: { action: <Button variant="outline">Retry</Button> } };
export const Dark: Story = { globals: { theme: "dark" } };
