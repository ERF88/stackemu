import type { Meta, StoryObj } from "@storybook/react-vite";
import { brandColor } from "@/brand/services";
import { RabbitMark } from "./RabbitMark";

const meta = {
  component: RabbitMark,
  args: { className: "size-8", style: { color: brandColor("rabbitmq") } },
} satisfies Meta<typeof RabbitMark>;
export default meta;

export const Default: StoryObj<typeof meta> = {};
export const Dark: StoryObj<typeof meta> = { globals: { theme: "dark" } };
