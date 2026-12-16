import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { seededClient, WithClient } from "@/testing/aws-stories";
import { CreateQueueDialog } from "./CreateQueueDialog";

const meta = {
  component: CreateQueueDialog,
  args: { open: true, onOpenChange: () => {}, onCreated: () => {} },
  decorators: [
    (Story) => (
      <WithClient client={seededClient(() => {})}>
        <Story />
      </WithClient>
    ),
  ],
} satisfies Meta<typeof CreateQueueDialog>;
export default meta;

export const Open: StoryObj<typeof meta> = {};
export const Dark: StoryObj<typeof meta> = { globals: { theme: "dark" } };
export const Quorum: StoryObj<typeof meta> = {
  play: async () => {
    await userEvent.selectOptions(await within(document.body).findByLabelText("Type"), "quorum");
  },
};

/** Submits a queue the platform rejects; fetch is stubbed for the run so no request leaves the page. */
export const Failed: StoryObj<typeof meta> = {
  play: async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      Response.json(
        {
          type: "urn:stackemu:problem:conflict",
          title: "conflict",
          status: 409,
          detail: "orders already exists with different settings",
        },
        { status: 409, headers: { "Content-Type": "application/problem+json" } },
      );
    try {
      const dialog = within(document.body);
      await userEvent.type(await dialog.findByLabelText("Name"), "orders");
      await userEvent.click(dialog.getByRole("button", { name: "Create" }));
      await waitFor(() =>
        expect(dialog.getByRole("alert")).toHaveTextContent("orders already exists with different settings"),
      );
    } finally {
      globalThis.fetch = realFetch;
    }
  },
};
