import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { seededClient, WithClient } from "@/testing/aws-stories";
import { CreateTopicDialog } from "./CreateTopicDialog";

const meta = {
  component: CreateTopicDialog,
  args: { open: true, onOpenChange: () => {}, onCreated: () => {} },
  decorators: [
    (Story) => (
      <WithClient client={seededClient(() => {})}>
        <Story />
      </WithClient>
    ),
  ],
} satisfies Meta<typeof CreateTopicDialog>;
export default meta;

export const Open: StoryObj<typeof meta> = {};
export const Dark: StoryObj<typeof meta> = { globals: { theme: "dark" } };

/** Submits a topic the platform rejects; fetch is stubbed for the run so no request leaves the page. */
export const Failed: StoryObj<typeof meta> = {
  play: async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      Response.json(
        {
          type: "urn:stackemu:problem:conflict",
          title: "conflict",
          status: 409,
          detail: "Topic already exists",
        },
        { status: 409, headers: { "Content-Type": "application/problem+json" } },
      );
    try {
      const dialog = within(document.body);
      await userEvent.type(await dialog.findByLabelText("Name"), "orders");
      await userEvent.click(dialog.getByRole("button", { name: "Create" }));
      await waitFor(() => expect(dialog.getByRole("alert")).toHaveTextContent("Topic already exists"));
    } finally {
      globalThis.fetch = realFetch;
    }
  },
};
