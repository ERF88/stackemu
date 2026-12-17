import type { Meta, StoryObj } from "@storybook/react-vite";
import { brandColor } from "@/brand/services";
import { WireMockMark } from "./WireMockMark";

const meta = {
  component: WireMockMark,
  args: { className: "size-8", style: { color: brandColor("wiremock") } },
} satisfies Meta<typeof WireMockMark>;
export default meta;

export const Default: StoryObj<typeof meta> = {};
export const Dark: StoryObj<typeof meta> = { globals: { theme: "dark" } };
