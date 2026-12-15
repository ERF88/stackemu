import type { Meta, StoryObj } from "@storybook/react-vite";
import { seededClient, WithClient } from "@/testing/aws-stories";
import { rabbitKeys } from "../api";
import { rabbitFixtures } from "../mocks";
import { AddBindingDialog } from "./AddBindingDialog";

const meta = {
  component: AddBindingDialog,
  args: { fixed: { queue: "invoices" }, open: true, onOpenChange: () => {} },
  decorators: [
    (Story) => (
      <WithClient
        client={seededClient((client) => {
          client.setQueryData(rabbitKeys.queues, rabbitFixtures.queues);
          client.setQueryData(rabbitKeys.exchanges, rabbitFixtures.exchanges);
        })}
      >
        <Story />
      </WithClient>
    ),
  ],
} satisfies Meta<typeof AddBindingDialog>;
export default meta;

/** From a queue's page, choosing an exchange. */
export const ToAnExchange: StoryObj<typeof meta> = {};
export const Dark: StoryObj<typeof meta> = { globals: { theme: "dark" } };
/** From an exchange's page, choosing a queue. */
export const ToAQueue: StoryObj<typeof meta> = { args: { fixed: { exchange: "events" } } };
