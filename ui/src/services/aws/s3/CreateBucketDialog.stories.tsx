import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { CreateBucketDialog } from "./CreateBucketDialog";
import { seededClient, WithClient } from "./stories-support";

const meta = {
  component: CreateBucketDialog,
  args: { open: true, onOpenChange: () => {} },
  decorators: [
    (Story) => (
      <WithClient client={seededClient(() => {})}>
        <Story />
      </WithClient>
    ),
  ],
} satisfies Meta<typeof CreateBucketDialog>;
export default meta;

export const Open: StoryObj<typeof meta> = {};
export const Dark: StoryObj<typeof meta> = { globals: { theme: "dark" } };

/** Submits a name the platform rejects; fetch is stubbed for the run so no request leaves the page. */
export const Failed: StoryObj<typeof meta> = {
  play: async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      Response.json(
        {
          type: "urn:stackemu:problem:invalid-request",
          title: "invalid-request",
          status: 400,
          detail: "Bucket name is invalid",
        },
        { status: 400, headers: { "Content-Type": "application/problem+json" } },
      );
    try {
      const dialog = within(document.body);
      await userEvent.type(await dialog.findByLabelText("Name"), "X");
      await userEvent.click(dialog.getByRole("button", { name: "Create" }));
      await waitFor(() => expect(dialog.getByRole("alert")).toHaveTextContent("Bucket name is invalid"));
    } finally {
      globalThis.fetch = realFetch;
    }
  },
};
