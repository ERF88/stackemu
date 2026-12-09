import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { expect } from "storybook/test";
import { LiveTable } from "./LiveTable";

type Row = { id: string; time: string; text: string };
const makeRows = (count: number): Row[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `m${i}`,
    time: `10:${String(Math.floor(i / 60) % 60).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}`,
    text: `order-${i} created`,
  }));

const meta = {
  component: LiveTable<Row>,
  decorators: [
    (Story) => (
      <div className="flex h-96 flex-col">
        <Story />
      </div>
    ),
  ],
  args: {
    rows: makeRows(12),
    received: 12,
    rowKey: (row) => row.id,
    columns: [
      { id: "time", header: "Time", cell: (row) => row.time, width: "6rem" },
      { id: "text", header: "Message", cell: (row) => row.text },
    ],
    paused: false,
    onPausedChange: () => {},
    label: "Messages",
    empty: <p className="p-4 text-text-muted text-sm">No messages yet.</p>,
  },
} satisfies Meta<typeof LiveTable<Row>>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Empty: Story = { args: { rows: [], received: 0 } };
export const ManyRows: Story = { args: { rows: makeRows(1000), received: 1000 } };
export const WithDetail: Story = {
  args: { renderDetail: (row) => <pre className="font-mono text-xs">{JSON.stringify(row, null, 2)}</pre> },
};
export const Paused: Story = {
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole("button", { name: "3 new messages" })).toBeVisible();
  },
  render: (args) => {
    const [paused, setPaused] = useState(false);
    const [received, setReceived] = useState(15);
    // pause first, then let 3 more messages arrive, so the table has something to count
    useEffect(() => setPaused(true), []);
    useEffect(() => {
      if (paused) setReceived(18);
    }, [paused]);
    return (
      <LiveTable
        {...args}
        rows={makeRows(received)}
        received={received}
        paused={paused}
        onPausedChange={setPaused}
      />
    );
  },
};
export const Dark: Story = { globals: { theme: "dark" } };
