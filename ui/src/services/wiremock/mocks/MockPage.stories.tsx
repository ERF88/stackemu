import type { Meta, StoryObj } from "@storybook/react-vite";
import { failed, pending, seededClient, WithClient } from "@/testing/aws-stories";
import { wiremockKeys } from "../api";
import { wiremockFixtures } from "../mocks";
import { MockPage } from "./MockPage";

const meta = { component: MockPage, args: { mock: "orders-create" } } satisfies Meta<typeof MockPage>;
export default meta;
type Story = StoryObj<typeof meta>;

const withState = (
  state: (client: Parameters<ReturnType<typeof pending>>[0]) => void,
): Story["decorators"] => [
  (Story) => (
    <WithClient client={seededClient(state)}>
      <Story />
    </WithClient>
  ),
];
const withMock = (id: string) =>
  withState((client) => client.setQueryData(wiremockKeys.mock(id), wiremockFixtures.mapping(id)));

export const Default: Story = { decorators: withMock("orders-create") };
export const FromFolder: Story = { args: { mock: "orders-list" }, decorators: withMock("orders-list") };
export const Loading: Story = { decorators: withState(pending(wiremockKeys.mock("orders-create"))) };
export const Failed: Story = { decorators: withState(failed(wiremockKeys.mock("orders-create"))) };
export const NotFound: Story = {
  args: { mock: "gone" },
  decorators: withState((client) =>
    client
      .getQueryCache()
      .build(client, { queryKey: wiremockKeys.mock("gone") })
      .setState({
        status: "error",
        fetchStatus: "idle",
        error: {
          type: "urn:stackemu:problem:not-found",
          title: "not-found",
          status: 404,
          detail: "Mock gone does not exist",
        } as unknown as Error,
        errorUpdateCount: 1,
      }),
  ),
};
