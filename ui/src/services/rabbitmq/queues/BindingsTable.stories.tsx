import type { Meta, StoryObj } from "@storybook/react-vite";
import { seededClient, WithClient } from "@/testing/aws-stories";
import { rabbitKeys } from "../api";
import { rabbitFixtures } from "../mocks";
import { BindingsTable } from "./BindingsTable";

const binding = (queue: string, routingKey: string) => ({
  exchange: "events",
  queue,
  routingKey,
  propertiesKey: routingKey,
});

const meta = {
  component: BindingsTable,
  args: {
    bindings: [binding("invoices", "invoice.#"), binding("orders/eu", "order.eu.*")],
    onRemove: () => {},
  },
  decorators: [
    (Story) => (
      <WithClient
        client={seededClient((client) => client.setQueryData(rabbitKeys.queues, rabbitFixtures.queues))}
      >
        <Story />
      </WithClient>
    ),
  ],
} satisfies Meta<typeof BindingsTable>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Empty: Story = { args: { bindings: [] } };
export const ReadOnly: Story = { args: { onRemove: undefined } };
/** A destination no queue answers to is another exchange. */
export const ToAnExchange: Story = {
  args: { bindings: [binding("invoices", "invoice.#"), binding("audit", "#")] },
};
export const ManyItems: Story = {
  args: {
    bindings: Array.from({ length: 30 }, (_, i) => binding(i % 2 ? "invoices" : "orders/eu", `route.${i}.#`)),
  },
};
