import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { MessagesTab } from "./MessagesTab";
import type { KafkaMessage } from "./useTopicStream";

const text = (value: string) => ({ text: value, base64: false });
const message = (offset: number, extra: Partial<KafkaMessage> = {}): KafkaMessage => ({
  partition: offset % 3,
  offset,
  timestamp: new Date(Date.UTC(2026, 11, 9, 10, 0, offset % 60)).toISOString(),
  key: text(`order-${offset}`),
  value: text(JSON.stringify({ id: offset, status: "created", items: [1, 2] })),
  headers: [{ key: "trace-id", value: text(`abc-${offset}`) }],
  ...extra,
});

/**
 * Stands in an EventSource that plays a script: the events to send once the page has attached its listeners, unless it
 * was closed first. The real EventSource comes back when the story is left.
 */
const scripted = (events: [string, unknown][]) => () => {
  class Scripted {
    private readonly listeners = new Map<string, ((event: MessageEvent) => void)[]>();
    private readonly timer: ReturnType<typeof setTimeout>;
    onopen: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor() {
      this.timer = setTimeout(() => {
        for (const [type, data] of events)
          for (const listener of this.listeners.get(type) ?? [])
            listener(new MessageEvent(type, { data: JSON.stringify(data) }));
      }, 0);
    }
    addEventListener(type: string, listener: (event: MessageEvent) => void) {
      this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
    }
    close() {
      clearTimeout(this.timer);
    }
  }
  const real = globalThis.EventSource;
  globalThis.EventSource = Scripted as unknown as typeof EventSource;
  return () => {
    globalThis.EventSource = real;
  };
};

const meta = { component: MessagesTab, args: { topic: "orders" } } satisfies Meta<typeof MessagesTab>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { beforeEach: scripted([]) };
export const Live: Story = {
  beforeEach: scripted([
    [
      "messages",
      {
        omitted: 0,
        messages: [
          message(0),
          message(1, { key: null, value: null }),
          message(2, { key: { text: "AAEC", base64: true }, value: { text: "3q2+7w==", base64: true } }),
          message(3, { value: text("plain text value") }),
        ],
      },
    ],
  ]),
  play: async ({ canvas }) => {
    await expect(await canvas.findByText("tombstone")).toBeInTheDocument();
  },
};
export const Skipped: Story = {
  beforeEach: scripted([["messages", { omitted: 250, messages: [message(0)] }]]),
};
export const Failed: Story = {
  beforeEach: scripted([["failed", { title: "Not found", detail: "Topic orders not found" }]]),
};
export const ManyItems: Story = {
  beforeEach: scripted([
    ["messages", { omitted: 0, messages: Array.from({ length: 1000 }, (_, offset) => message(offset)) }],
  ]),
};
