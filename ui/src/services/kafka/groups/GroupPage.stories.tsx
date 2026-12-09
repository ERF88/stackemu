import type { Meta, StoryObj } from "@storybook/react-vite";
import { failed, pending, seededClient, WithClient } from "@/testing/aws-stories";
import { type GroupDetails, kafkaKeys } from "../api";
import { kafkaFixtures } from "../mocks";
import { GroupPage } from "./GroupPage";

const group = kafkaFixtures.groupDetails("billing");

const meta = { component: GroupPage, args: { group: "billing" } } satisfies Meta<typeof GroupPage>;
export default meta;
type Story = StoryObj<typeof meta>;

const withState =
  (state: (client: Parameters<ReturnType<typeof pending>>[0]) => void): Story["decorators"] =>
  (Story) => (
    <WithClient client={seededClient(state)}>
      <Story />
    </WithClient>
  );
const withGroup = (data: GroupDetails) =>
  withState((client) => client.setQueryData(kafkaKeys.group(data.group), data));

export const Default: Story = { decorators: withGroup(group) };
/** No members: the reset button is enabled. */
export const Stopped: Story = {
  decorators: withGroup({ ...group, state: "Empty", members: [] }),
};
export const Empty: Story = {
  decorators: withGroup({ ...group, state: "Empty", members: [], offsets: [] }),
};
export const ManyItems: Story = {
  decorators: withGroup({
    ...group,
    members: Array.from({ length: 24 }, (_, i) => ({
      memberId: `m-${i}`,
      clientId: `billing-${i}`,
      host: `/10.0.0.${i + 1}`,
      assignments: [`orders-${i}`, `payments-${i}`],
    })),
    offsets: ["orders", "payments", "refunds"].flatMap((topic) =>
      Array.from({ length: 24 }, (_, partition) => ({
        topic,
        partition,
        committed: 1_000_000 + partition,
        end: 1_000_000 + 25 * partition * partition,
        lag: 25 * partition * partition - partition,
      })),
    ),
  }),
};
export const Loading: Story = { decorators: withState(pending(kafkaKeys.group("billing"))) };
export const Failed: Story = { decorators: withState(failed(kafkaKeys.group("billing"))) };
