import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn, userEvent, within } from "storybook/test";
import { wiremockFixtures } from "../mocks";
import { MockEditor } from "./MockEditor";

const meta = {
  component: MockEditor,
  args: { initial: wiremockFixtures.mapping("orders-create"), onSave: fn(), saving: false },
} satisfies Meta<typeof MockEditor>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Blank: Story = {
  args: { initial: { request: { method: "GET", urlPath: "/" }, response: { status: 200 } } },
};
/** A mock with parts the form does not show: it says where to edit them. */
export const WithHiddenParts: Story = {
  args: {
    initial: {
      ...wiremockFixtures.mapping("orders-create"),
      priority: 2,
      request: { method: "POST", urlPath: "/orders", bodyPatterns: [{ matchesJsonPath: "$.id" }] },
    },
  },
};
export const ManyHeaders: Story = {
  args: {
    initial: {
      request: { method: "GET", url: "/many" },
      response: {
        status: 200,
        headers: Object.fromEntries(Array.from({ length: 12 }, (_, n) => [`X-Header-${n}`, `value ${n}`])),
      },
    },
  },
};
export const BodyFromFile: Story = {
  args: {
    initial: { request: { method: "GET", url: "/file" }, response: { status: 200, bodyFileName: "a.json" } },
  },
};
export const Saving: Story = { args: { saving: true } };
export const Failed: Story = {
  args: {
    error: { title: "invalid-request", status: 400, detail: "Error parsing JSON at /request/foo: unknown" },
  },
};
/** An empty status says why Save is disabled. */
export const InvalidStatus: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.clear(within(canvasElement).getByLabelText("Status"));
  },
};
/** A header name set twice is flagged, since WireMock would keep only one of them. */
export const RepeatedHeader: Story = {
  args: {
    initial: {
      request: { method: "GET", url: "/twice" },
      response: { status: 200, headers: { "Content-Type": "application/json", "X-Trace": "1" } },
    },
  },
  play: async ({ canvasElement }) => {
    const second = within(canvasElement).getByLabelText("Header 2 name");
    await userEvent.clear(second);
    await userEvent.type(second, "content-type");
  },
};
