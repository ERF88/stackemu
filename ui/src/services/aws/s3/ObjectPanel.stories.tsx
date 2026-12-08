import type { Meta, StoryObj } from "@storybook/react-vite";
import { awsKeys } from "../api";
import { ObjectPanel } from "./ObjectPanel";
import { details, seededClient, WithClient } from "./stories-support";

const meta = {
  component: ObjectPanel,
  args: { bucket: "uploads", objectKey: "data.json", onClose: () => {} },
} satisfies Meta<typeof ObjectPanel>;
export default meta;
type Story = StoryObj<typeof meta>;

const seeded =
  (key: string, size: number, contentType: string, text?: string): Story["decorators"] =>
  (Story) => (
    <WithClient
      client={seededClient((client) => {
        client.setQueryData(awsKeys.object("uploads", key), details(key, size, contentType));
        if (text !== undefined) client.setQueryData([...awsKeys.object("uploads", key), "text"], text);
      })}
    >
      <Story />
    </WithClient>
  );

export const Json: Story = { decorators: seeded("data.json", 17, "application/json", '{"a":1,"b":[1,2]}') };
export const Image: Story = {
  args: { objectKey: "pic.png" },
  decorators: seeded("pic.png", 4096, "image/png"),
};
export const NoPreview: Story = {
  args: { objectKey: "archive.zip" },
  decorators: seeded("archive.zip", 10240, "application/zip"),
};
export const Loading: Story = {
  args: { objectKey: "slow.bin" },
  decorators: [
    (Story) => (
      <WithClient client={seededClient(() => {})}>
        <Story />
      </WithClient>
    ),
  ],
};
