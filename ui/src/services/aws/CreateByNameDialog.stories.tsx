import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { seededClient, WithClient } from "@/testing/aws-stories";
import { CreateByNameDialog } from "./CreateByNameDialog";

const meta = {
  component: CreateByNameDialog,
  args: {
    open: true,
    onOpenChange: () => {},
    onCreated: () => {},
    title: "Create bucket",
    create: async (_name: string): Promise<unknown> => undefined,
    invalidate: ["aws", "s3", "buckets"],
  },
  decorators: [
    (Story) => (
      <WithClient client={seededClient(() => {})}>
        <Story />
      </WithClient>
    ),
  ],
} satisfies Meta<typeof CreateByNameDialog>;
export default meta;

export const Open: StoryObj<typeof meta> = {};
export const WithHint: StoryObj<typeof meta> = {
  args: { title: "Create queue", hint: "End the name with .fifo for a FIFO queue." },
};
export const Dark: StoryObj<typeof meta> = { globals: { theme: "dark" } };

/** Submits a name the platform rejects. */
export const Failed: StoryObj<typeof meta> = {
  args: {
    create: () =>
      Promise.reject({
        type: "urn:stackemu:problem:invalid-request",
        title: "invalid-request",
        status: 400,
        detail: "Bucket name is invalid",
      }),
  },
  play: async () => {
    const dialog = within(document.body);
    await userEvent.type(await dialog.findByLabelText("Name"), "X");
    await userEvent.click(dialog.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(dialog.getByRole("alert")).toHaveTextContent("Bucket name is invalid"));
  },
};
