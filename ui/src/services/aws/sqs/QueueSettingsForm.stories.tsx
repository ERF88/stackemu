import type { Meta, StoryObj } from "@storybook/react-vite";
import { seededClient, WithClient } from "@/testing/aws-stories";
import { QueueSettingsForm } from "./QueueSettingsForm";

const queue = {
  name: "jobs",
  url: "http://localhost:4566/000000000000/jobs",
  fifo: false,
  messages: 0,
  inFlight: 0,
  delayed: 0,
  attributes: { VisibilityTimeout: "30", DelaySeconds: "0", MessageRetentionPeriod: "345600" },
};

const meta = {
  component: QueueSettingsForm,
  args: { queue },
  decorators: [
    (Story) => (
      <WithClient client={seededClient(() => {})}>
        <Story />
      </WithClient>
    ),
  ],
} satisfies Meta<typeof QueueSettingsForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Fifo: Story = { args: { queue: { ...queue, name: "orders.fifo", fifo: true } } };
