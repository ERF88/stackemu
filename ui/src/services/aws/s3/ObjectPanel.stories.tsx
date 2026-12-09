import type { Meta, StoryObj } from "@storybook/react-vite";
import { details, failed, pending, seededClient, WithClient } from "@/testing/aws-stories";
import { awsKeys } from "../api";
import { ObjectPanel } from "./ObjectPanel";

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
export const NoPreview: Story = {
  args: { objectKey: "archive.zip" },
  decorators: seeded("archive.zip", 10240, "application/zip"),
};
const inState = (state: Parameters<typeof seededClient>[0]): Story["decorators"] => [
  (Story) => (
    <WithClient client={seededClient(state)}>
      <Story />
    </WithClient>
  ),
];

export const Loading: Story = { decorators: inState(pending(awsKeys.object("uploads", "data.json"))) };
export const Failed: Story = { decorators: inState(failed(awsKeys.object("uploads", "data.json"))) };
