import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { seededClient, WithClient } from "@/testing/aws-stories";
import { CreateExchangeDialog } from "./CreateExchangeDialog";

const meta = {
  component: CreateExchangeDialog,
  args: { open: true, onOpenChange: () => {}, onCreated: () => {} },
  decorators: [
    (Story) => (
      <WithClient client={seededClient(() => {})}>
        <Story />
      </WithClient>
    ),
  ],
} satisfies Meta<typeof CreateExchangeDialog>;
export default meta;

export const Open: StoryObj<typeof meta> = {};
export const Dark: StoryObj<typeof meta> = { globals: { theme: "dark" } };

/** Submits an exchange the platform rejects; fetch is stubbed for the run so no request leaves the page. */
export const Failed: StoryObj<typeof meta> = {
  play: async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      Response.json(
        {
          type: "urn:stackemu:problem:conflict",
          title: "conflict",
          status: 409,
          detail: "events already exists with different settings",
        },
        { status: 409, headers: { "Content-Type": "application/problem+json" } },
      );
    try {
      const dialog = within(document.body);
      await userEvent.type(await dialog.findByLabelText("Name"), "events");
      await userEvent.click(dialog.getByRole("button", { name: "Create" }));
      await waitFor(() =>
        expect(dialog.getByRole("alert")).toHaveTextContent("events already exists with different settings"),
      );
    } finally {
      globalThis.fetch = realFetch;
    }
  },
};
