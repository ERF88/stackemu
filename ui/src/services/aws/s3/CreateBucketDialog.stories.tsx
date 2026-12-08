import type { Meta, StoryObj } from "@storybook/react-vite";
import { CreateBucketDialog } from "./CreateBucketDialog";
import { seededClient, WithClient } from "./stories-support";

const meta = {
  component: CreateBucketDialog,
  args: { open: true, onOpenChange: () => {} },
  decorators: [
    (Story) => (
      <WithClient client={seededClient(() => {})}>
        <Story />
      </WithClient>
    ),
  ],
} satisfies Meta<typeof CreateBucketDialog>;
export default meta;

export const Open: StoryObj<typeof meta> = {};
export const Dark: StoryObj<typeof meta> = { globals: { theme: "dark" } };
