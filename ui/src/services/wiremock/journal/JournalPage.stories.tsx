import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { PLATFORM_KEY } from "@/features/overview/usePlatform";
import { seededClient, WithClient } from "@/testing/aws-stories";
import { platform, service } from "@/testing/fixtures";
import { scripted } from "@/testing/scripted-event-source";
import type { RequestSummary } from "../api";
import { wiremockFixtures } from "../mocks";
import { JournalPage } from "./JournalPage";

const client = () =>
  seededClient((c) =>
    c.setQueryData(
      PLATFORM_KEY,
      platform({
        services: [
          service({
            id: "wiremock",
            displayName: "WireMock",
            connections: [{ key: "wiremock.url", label: "Base URL", value: "http://localhost:8089" }],
          }),
        ],
      }),
    ),
  );

const meta = {
  component: JournalPage,
  decorators: [
    (Story) => (
      <WithClient client={client()}>
        <Story />
      </WithClient>
    ),
  ],
} satisfies Meta<typeof JournalPage>;
export default meta;
type Story = StoryObj<typeof meta>;

const request = (n: number): RequestSummary => ({
  id: `r${n}`,
  loggedAt: new Date(Date.UTC(2026, 11, 16, 10, 0, n % 60)).toISOString(),
  method: n % 3 === 0 ? "POST" : "GET",
  url: `/orders/${n}`,
  status: n % 5 === 0 ? 404 : 200,
  matched: n % 5 !== 0,
  ...(n % 5 !== 0 ? { mockId: "orders-list" } : {}),
});

export const Empty: Story = { beforeEach: scripted([]) };
export const Live: Story = {
  beforeEach: scripted([["requests", { requests: wiremockFixtures.requests }]]),
  play: async ({ canvas }) => {
    await expect(await canvas.findByText("2 without a match")).toBeInTheDocument();
  },
};
export const Failed: Story = {
  beforeEach: scripted([["failed", { title: "Unreachable", detail: "WireMock did not answer in time" }]]),
};
export const ManyItems: Story = {
  beforeEach: scripted([["requests", { requests: Array.from({ length: 1000 }, (_, n) => request(n)) }]]),
};
