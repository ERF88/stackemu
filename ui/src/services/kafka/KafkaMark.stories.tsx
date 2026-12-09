import type { Meta, StoryObj } from "@storybook/react-vite";
import { brandColor } from "@/brand/services";
import { KafkaMark } from "./KafkaMark";

const meta = {
  component: KafkaMark,
  args: { className: "size-8", style: { color: brandColor("kafka") } },
} satisfies Meta<typeof KafkaMark>;
export default meta;

export const Default: StoryObj<typeof meta> = {};
export const Dark: StoryObj<typeof meta> = { globals: { theme: "dark" } };
