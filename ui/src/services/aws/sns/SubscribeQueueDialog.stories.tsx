import type { Meta, StoryObj } from "@storybook/react-vite";
import { seededClient, WithClient } from "@/testing/aws-stories";
import { awsKeys } from "../api";
import { awsFixtures } from "../mocks";
import { SubscribeQueueDialog } from "./SubscribeQueueDialog";

const meta = {
  component: SubscribeQueueDialog,
  args: { topic: "alerts", open: true, onOpenChange: () => {} },
  decorators: [
    (Story) => (
      <WithClient client={seededClient((client) => client.setQueryData(awsKeys.queues, awsFixtures.queues))}>
        <Story />
      </WithClient>
    ),
  ],
} satisfies Meta<typeof SubscribeQueueDialog>;
export default meta;

export const Open: StoryObj<typeof meta> = {};
export const Dark: StoryObj<typeof meta> = { globals: { theme: "dark" } };
