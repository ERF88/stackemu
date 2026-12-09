import type { Meta, StoryObj } from "@storybook/react-vite";
import { details, failed, listing, pending, seededClient, WithClient } from "@/testing/aws-stories";
import { awsKeys } from "../api";
import { BucketPage } from "./BucketPage";

const modified = "2026-12-03T10:00:00Z";
const object = (key: string, size: number) => ({ key, size, lastModified: modified, etag: '"e"' });

const meta = { component: BucketPage, args: { bucket: "uploads", prefix: "" } } satisfies Meta<
  typeof BucketPage
>;
export default meta;
type Story = StoryObj<typeof meta>;

const withListing =
  (
    page: Parameters<typeof listing>[2],
    extra: (client: Parameters<ReturnType<typeof listing>>[0]) => void = () => {},
  ): Story["decorators"] =>
  (Story) => (
    <WithClient
      client={seededClient((client) => {
        listing("uploads", "", page)(client);
        extra(client);
      })}
    >
      <Story />
    </WithClient>
  );

export const Default: Story = {
  decorators: withListing({
    prefixes: ["docs/", "images/"],
    objects: [object("readme.md", 2048), object("data.json", 512)],
  }),
};

export const Empty: Story = { decorators: withListing({ prefixes: [], objects: [] }) };

export const ManyItems: Story = {
  decorators: withListing({
    prefixes: ["docs/"],
    objects: Array.from({ length: 60 }, (_, i) => object(`report-${i + 1}.csv`, 1024 * (i + 1))),
    nextToken: "next",
  }),
};

export const WithObjectOpen: Story = {
  args: { objectKey: "data.json" },
  decorators: withListing({ prefixes: [], objects: [object("data.json", 17)] }, (client) => {
    client.setQueryData(
      ["aws", "s3", "buckets", "uploads", "object", "data.json"],
      details("data.json", 17, "application/json"),
    );
    client.setQueryData(
      ["aws", "s3", "buckets", "uploads", "object", "data.json", "text"],
      '{"a":1,"b":[1,2]}',
    );
  }),
};

const withState =
  (state: (client: Parameters<ReturnType<typeof listing>>[0]) => void): Story["decorators"] =>
  (Story) => (
    <WithClient client={seededClient(state)}>
      <Story />
    </WithClient>
  );

export const Loading: Story = { decorators: withState(pending(awsKeys.objects("uploads", ""))) };
export const Failed: Story = { decorators: withState(failed(awsKeys.objects("uploads", ""))) };
