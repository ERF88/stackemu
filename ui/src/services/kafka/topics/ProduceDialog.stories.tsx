import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { seededClient, WithClient } from "@/testing/aws-stories";
import { kafkaFixtures } from "../mocks";
import { ProduceDialog } from "./ProduceDialog";

const meta = {
  component: ProduceDialog,
  args: { topic: kafkaFixtures.topicDetails("orders"), open: true, onOpenChange: () => {} },
  decorators: [
    (Story) => (
      <WithClient client={seededClient(() => {})}>
        <Story />
      </WithClient>
    ),
  ],
} satisfies Meta<typeof ProduceDialog>;
export default meta;

export const Open: StoryObj<typeof meta> = {};
export const Dark: StoryObj<typeof meta> = { globals: { theme: "dark" } };

/** Adds a header row, so the row layout is checked too. */
export const WithHeader: StoryObj<typeof meta> = {
  play: async () => {
    const dialog = within(document.body);
    await userEvent.click(await dialog.findByRole("button", { name: "Add header" }));
    await userEvent.type(dialog.getByLabelText("Header 1 key"), "trace-id");
  },
};

/** Sends a record the platform rejects; fetch is stubbed for the run so no request leaves the page. */
export const Failed: StoryObj<typeof meta> = {
  play: async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      Response.json(
        {
          type: "urn:stackemu:problem:invalid-request",
          title: "invalid-request",
          status: 400,
          detail: "The record is too large",
        },
        { status: 400, headers: { "Content-Type": "application/problem+json" } },
      );
    try {
      const dialog = within(document.body);
      await userEvent.click(await dialog.findByRole("button", { name: "Send record" }));
      await waitFor(() => expect(dialog.getByRole("alert")).toHaveTextContent("The record is too large"));
    } finally {
      globalThis.fetch = realFetch;
    }
  },
};
