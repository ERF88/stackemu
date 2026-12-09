import type { Meta, StoryObj } from "@storybook/react-vite";
import { seededClient, WithClient } from "@/testing/aws-stories";
import { SendMessageForm } from "./SendMessageForm";

const queue = {
  name: "jobs",
  url: "http://localhost:4566/000000000000/jobs",
  fifo: false,
  messages: 0,
  inFlight: 0,
  delayed: 0,
  attributes: {},
};

const meta = {
  component: SendMessageForm,
  args: { queue },
  decorators: [
    (Story) => (
      <WithClient client={seededClient(() => {})}>
        <Story />
      </WithClient>
    ),
  ],
} satisfies Meta<typeof SendMessageForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Fifo: Story = { args: { queue: { ...queue, name: "orders.fifo", fifo: true } } };
