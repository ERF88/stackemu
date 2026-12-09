import type { Meta, StoryObj } from "@storybook/react-vite";
import { brandColor } from "@/brand/services";
import { AwsMark } from "./AwsMark";

const meta = {
  component: AwsMark,
  args: { className: "size-8", style: { color: brandColor("aws") } },
} satisfies Meta<typeof AwsMark>;
export default meta;

export const Default: StoryObj<typeof meta> = {};
export const Dark: StoryObj<typeof meta> = { globals: { theme: "dark" } };
