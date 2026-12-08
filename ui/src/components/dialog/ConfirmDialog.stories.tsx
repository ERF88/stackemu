import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "./ConfirmDialog";

const meta = {
  component: ConfirmDialog,
  args: {
    title: "Delete bucket",
    description: "The bucket and every object in it will be removed. This cannot be undone.",
    confirmLabel: "Delete",
    onConfirm: () => {},
    trigger: <Button variant="outline">Delete bucket</Button>,
  },
} satisfies Meta<typeof ConfirmDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

const open: Story["play"] = async ({ canvasElement }) => {
  await userEvent.click(within(canvasElement).getByRole("button", { name: "Delete bucket" }));
  await expect(within(document.body).getByRole("dialog")).toBeInTheDocument();
};

export const Closed: Story = {};
export const Open: Story = { play: open };
export const TypeToConfirm: Story = { args: { typeToConfirm: "uploads" }, play: open };
export const Dark: Story = { args: { typeToConfirm: "uploads" }, play: open, globals: { theme: "dark" } };
