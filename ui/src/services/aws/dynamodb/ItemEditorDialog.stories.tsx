import type { Meta, StoryObj } from "@storybook/react-vite";
import { type Item, parseLossless, type Table } from "../api";
import { seededClient, WithClient } from "../s3/stories-support";
import { ItemEditorDialog } from "./ItemEditorDialog";

const table: Table = {
  name: "orders",
  status: "ACTIVE",
  itemCount: 1,
  partitionKey: { name: "id", type: "S" },
  sortKey: { name: "version", type: "N" },
};

const meta = {
  component: ItemEditorDialog,
  args: { table, open: true, onOpenChange: () => {} },
  decorators: [
    (Story) => (
      <WithClient client={seededClient(() => {})}>
        <Story />
      </WithClient>
    ),
  ],
} satisfies Meta<typeof ItemEditorDialog>;
export default meta;

export const New: StoryObj<typeof meta> = {};
export const Edit: StoryObj<typeof meta> = {
  args: {
    item: parseLossless(
      '{"id":"order-1","version":1,"total":12345678901234567890.123,"tags":{"$stringSet":["a","b"]}}',
    ) as Item,
  },
};
export const Dark: StoryObj<typeof meta> = { ...Edit, globals: { theme: "dark" } };
