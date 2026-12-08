import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { type AttributeRow, FifoIdFields, MessageAttributeRows } from "./MessageFields";

function Fields({ initial, fifo }: { initial: AttributeRow[]; fifo: boolean }) {
  const [rows, setRows] = useState(initial);
  const [groupId, setGroupId] = useState("");
  const [deduplicationId, setDeduplicationId] = useState("");
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <MessageAttributeRows rows={rows} onChange={setRows} />
      {fifo && (
        <FifoIdFields
          groupId={groupId}
          deduplicationId={deduplicationId}
          onGroupId={setGroupId}
          onDeduplicationId={setDeduplicationId}
        />
      )}
    </div>
  );
}

const meta = { component: Fields, args: { initial: [], fifo: false } } satisfies Meta<typeof Fields>;
export default meta;

export const Empty: StoryObj<typeof meta> = {};
export const ManyItems: StoryObj<typeof meta> = {
  args: {
    initial: [
      { name: "source", type: "String", value: "checkout" },
      { name: "attempt", type: "Number", value: "2" },
      { name: "signature", type: "Binary", value: "AQID" },
    ],
  },
};
export const Fifo: StoryObj<typeof meta> = { args: { fifo: true } };
export const Dark: StoryObj<typeof meta> = { args: { fifo: true }, globals: { theme: "dark" } };
