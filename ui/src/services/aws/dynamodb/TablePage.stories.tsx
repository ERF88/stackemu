import type { Meta, StoryObj } from "@storybook/react-vite";
import type { QueryClient } from "@tanstack/react-query";
import { failed, pending, seededClient, WithClient } from "@/testing/aws-stories";
import { awsKeys, type Item, parseLossless, type Table } from "../api";
import { TablePage } from "./TablePage";

const table: Table = {
  name: "orders",
  status: "ACTIVE",
  itemCount: 2,
  partitionKey: { name: "id", type: "S" },
  sortKey: { name: "version", type: "N" },
};
const item = (n: number) =>
  parseLossless(`{"id":"order-${n}","version":${n},"total":12345678901234567890.123,"paid":true}`) as Item;

const meta = { component: TablePage, args: { table: "orders" } } satisfies Meta<typeof TablePage>;
export default meta;
type Story = StoryObj<typeof meta>;

const withState =
  (state: (client: QueryClient) => void): Story["decorators"] =>
  (Story) => (
    <WithClient client={seededClient(state)}>
      <Story />
    </WithClient>
  );
const withItems = (items: Item[], cursor?: string, data: Table = table) =>
  withState((client) => {
    client.setQueryData(awsKeys.tables, [data]);
    client.setQueryData(awsKeys.items(data.name), { pages: [{ items, cursor }], pageParams: [undefined] });
  });

export const Default: Story = { decorators: withItems([item(1), item(2)], "next") };
export const Empty: Story = { decorators: withItems([]) };
export const ManyItems: Story = {
  decorators: withItems(
    Array.from({ length: 50 }, (_, n) => item(n)),
    "next",
  ),
};
export const Loading: Story = {
  decorators: withState((client) => {
    pending(awsKeys.tables)(client);
    pending(awsKeys.items("orders"))(client);
  }),
};
export const Failed: Story = {
  decorators: withState((client) => {
    failed(awsKeys.tables)(client);
    pending(awsKeys.items("orders"))(client);
  }),
};
