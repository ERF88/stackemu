import type { Meta, StoryObj } from "@storybook/react-vite";
import { failed, pending, seededClient, WithClient } from "@/testing/aws-stories";
import { type ExchangeDetails, rabbitKeys } from "../api";
import { rabbitFixtures } from "../mocks";
import { ExchangePage } from "./ExchangePage";

const exchange = rabbitFixtures.exchangeDetails("events");

const meta = {
  component: ExchangePage,
  args: { exchange: "events" },
} satisfies Meta<typeof ExchangePage>;
export default meta;
type Story = StoryObj<typeof meta>;

const withState =
  (state: (client: Parameters<ReturnType<typeof pending>>[0]) => void): Story["decorators"] =>
  (Story) => (
    <WithClient client={seededClient(state)}>
      <Story />
    </WithClient>
  );
const withExchange = (data: ExchangeDetails) =>
  withState((client) => {
    client.setQueryData(rabbitKeys.exchange(data.summary.name), data);
    client.setQueryData(rabbitKeys.queues, rabbitFixtures.queues);
    client.setQueryData(rabbitKeys.exchanges, rabbitFixtures.exchanges);
  });

export const Default: Story = { decorators: withExchange(exchange) };
export const NoBindings: Story = {
  decorators: withExchange({ ...exchange, bindings: [], publishInRate: 0 }),
};
export const ToAnExchange: Story = {
  decorators: withExchange({
    ...exchange,
    bindings: [
      ...exchange.bindings,
      { exchange: "events", queue: "audit", routingKey: "#", propertiesKey: "#" },
    ],
  }),
};
/** The default exchange: no delete, no bindings. */
export const DefaultExchange: Story = {
  args: { exchange: "amq.default" },
  decorators: withExchange(rabbitFixtures.exchangeDetails("amq.default", { bindings: [] })),
};
/** A built-in exchange: bindings, but no delete. */
export const BuiltIn: Story = {
  args: { exchange: "amq.topic" },
  decorators: withExchange(rabbitFixtures.exchangeDetails("amq.topic")),
};
export const ManyItems: Story = {
  decorators: withExchange({
    ...exchange,
    publishInRate: 1_250.5,
    bindings: Array.from({ length: 24 }, (_, i) => ({
      exchange: "events",
      queue: i % 2 ? "invoices" : "orders/eu",
      routingKey: `invoice.region-${i}.#`,
      propertiesKey: `invoice.region-${i}.#`,
    })),
  }),
};
export const Loading: Story = { decorators: withState(pending(rabbitKeys.exchange("events"))) };
export const Failed: Story = { decorators: withState(failed(rabbitKeys.exchange("events"))) };
