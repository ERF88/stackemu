import type { Meta, StoryObj } from "@storybook/react-vite";
import { CodeBlock } from "./CodeBlock";

const meta = {
  component: CodeBlock,
  args: {
    language: "yaml",
    copyLabel: "Copy",
    code: "version: 1\nproject: shop\nservices:\n  aws:\n    s3:\n      buckets: [uploads]",
  },
} satisfies Meta<typeof CodeBlock>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const LongLines: Story = {
  args: {
    code: 'docker run --rm -p 7070:7070 -v /var/run/docker.sock:/var/run/docker.sock -v "$PWD:/project" ghcr.io/erf88/stackemu:latest',
  },
};
export const Dark: Story = { globals: { theme: "dark" } };
