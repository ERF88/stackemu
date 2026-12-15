import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { seededClient, WithClient } from "@/testing/aws-stories";
import { PublishDialog } from "./PublishDialog";

const meta = {
  component: PublishDialog,
  args: { exchange: "events", routingKey: "invoice.paid", open: true, onOpenChange: () => {} },
  decorators: [
    (Story) => (
      <WithClient client={seededClient(() => {})}>
        <Story />
      </WithClient>
    ),
  ],
} satisfies Meta<typeof PublishDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Stubs fetch for a run, so no request leaves the page, and puts the real one back afterwards. */
const withFetch = (answer: () => Response, run: () => Promise<void>) => async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => answer();
  try {
    await run();
  } finally {
    globalThis.fetch = realFetch;
  }
};
const publish = async () => {
  const dialog = within(document.body);
  await userEvent.click(await dialog.findByRole("button", { name: "Publish" }));
  return dialog;
};

export const Open: Story = {};
export const Dark: Story = { globals: { theme: "dark" } };
export const ToTheDefaultExchange: Story = { args: { exchange: "amq.default", routingKey: "invoices" } };

/** A header row and the properties section opened, so both layouts are checked. */
export const WithHeaderAndProperties: Story = {
  play: async () => {
    const dialog = within(document.body);
    await userEvent.click(await dialog.findByRole("button", { name: "Add header" }));
    await userEvent.type(dialog.getByLabelText("Header 1 key"), "trace-id");
    await userEvent.click(dialog.getByText("Properties"));
    await userEvent.type(dialog.getByLabelText("Content type"), "application/json");
  },
};
export const Routed: Story = {
  play: withFetch(
    () => Response.json({ routed: true }),
    async () => {
      const dialog = await publish();
      await dialog.findByText("Routed to at least one queue");
    },
  ),
};
export const NotRouted: Story = {
  play: withFetch(
    () => Response.json({ routed: false }),
    async () => {
      const dialog = await publish();
      await dialog.findByText("No queue received this message: check the routing key and bindings");
    },
  ),
};
export const Failed: Story = {
  play: withFetch(
    () =>
      Response.json(
        {
          type: "urn:stackemu:problem:invalid-request",
          title: "invalid-request",
          status: 400,
          detail: "Header trace has no value",
        },
        { status: 400, headers: { "Content-Type": "application/problem+json" } },
      ),
    async () => {
      const dialog = await publish();
      await waitFor(() => expect(dialog.getByRole("alert")).toHaveTextContent("Header trace has no value"));
    },
  ),
};
