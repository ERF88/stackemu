import type { Meta, StoryObj } from "@storybook/react-vite";
import { seededClient, WithClient } from "@/testing/aws-stories";
import { PublishForm } from "./PublishForm";

const topic = {
  name: "alerts",
  arn: "arn:aws:sns:us-east-1:000000000000:alerts",
  fifo: false,
  subscriptions: 0,
};

const meta = {
  component: PublishForm,
  args: { topic },
  decorators: [
    (Story) => (
      <WithClient client={seededClient(() => {})}>
        <Story />
      </WithClient>
    ),
  ],
} satisfies Meta<typeof PublishForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Fifo: Story = { args: { topic: { ...topic, name: "orders.fifo", fifo: true } } };
