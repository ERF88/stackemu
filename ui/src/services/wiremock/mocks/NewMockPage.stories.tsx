import type { Meta, StoryObj } from "@storybook/react-vite";
import { failed, pending, seededClient, WithClient } from "@/testing/aws-stories";
import { wiremockKeys } from "../api";
import { wiremockFixtures } from "../mocks";
import { NewMockPage } from "./NewMockPage";

const meta = { component: NewMockPage } satisfies Meta<typeof NewMockPage>;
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

export const Blank: Story = { decorators: withState(() => {}) };
export const FromRequest: Story = {
  args: { from: "req-unmatched" },
  decorators: withState((client) =>
    client.setQueryData(
      wiremockKeys.request("req-unmatched"),
      wiremockFixtures.requestDetails("req-unmatched"),
    ),
  ),
};
export const Loading: Story = {
  args: { from: "req-unmatched" },
  decorators: withState(pending(wiremockKeys.request("req-unmatched"))),
};
export const Failed: Story = {
  args: { from: "req-unmatched" },
  decorators: withState(failed(wiremockKeys.request("req-unmatched"))),
};
