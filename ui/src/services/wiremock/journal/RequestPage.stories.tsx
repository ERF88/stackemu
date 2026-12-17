import type { Meta, StoryObj } from "@storybook/react-vite";
import { failed, pending, seededClient, WithClient } from "@/testing/aws-stories";
import { wiremockKeys } from "../api";
import { wiremockFixtures } from "../mocks";
import { RequestPage } from "./RequestPage";

const meta = { component: RequestPage, args: { request: "req-matched" } } satisfies Meta<typeof RequestPage>;
export default meta;
type Story = StoryObj<typeof meta>;

const withRequest = (id: string): Story["decorators"] => [
  (Story) => (
    <WithClient
      client={seededClient((client) => {
        client.setQueryData(wiremockKeys.request(id), wiremockFixtures.requestDetails(id));
        client.setQueryData(wiremockKeys.mocks, wiremockFixtures.mocks);
      })}
    >
      <Story />
    </WithClient>
  ),
];
const withState = (
  state: (client: Parameters<ReturnType<typeof pending>>[0]) => void,
): Story["decorators"] => [
  (Story) => (
    <WithClient client={seededClient(state)}>
      <Story />
    </WithClient>
  ),
];

export const Matched: Story = { decorators: withRequest("req-matched") };
export const Unmatched: Story = {
  args: { request: "req-unmatched" },
  decorators: withRequest("req-unmatched"),
};
export const Binary: Story = { args: { request: "req-binary" }, decorators: withRequest("req-binary") };
export const Loading: Story = { decorators: withState(pending(wiremockKeys.request("req-matched"))) };
export const Failed: Story = { decorators: withState(failed(wiremockKeys.request("req-matched"))) };
export const NotFound: Story = {
  args: { request: "gone" },
  decorators: withState((client) =>
    client
      .getQueryCache()
      .build(client, { queryKey: wiremockKeys.request("gone") })
      .setState({
        status: "error",
        fetchStatus: "idle",
        error: {
          type: "urn:stackemu:problem:not-found",
          title: "not-found",
          status: 404,
          detail: "Request gone is no longer in the journal",
        } as unknown as Error,
        errorUpdateCount: 1,
      }),
  ),
};
