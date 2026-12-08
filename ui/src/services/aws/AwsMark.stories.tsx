import type { Meta, StoryObj } from "@storybook/react-vite";
import { AwsMark } from "./AwsMark";

const meta = {
  component: AwsMark,
  args: { className: "size-8 text-[#ea580c]" },
} satisfies Meta<typeof AwsMark>;
export default meta;

export const Default: StoryObj<typeof meta> = {};
export const Dark: StoryObj<typeof meta> = { globals: { theme: "dark" } };
