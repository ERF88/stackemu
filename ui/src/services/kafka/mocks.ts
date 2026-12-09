import { HttpResponse, http } from "msw";
import type { GroupDetails, GroupSummary, TopicDetails, TopicSummary } from "./api";

/** A topic as the API describes it: three partitions of 40 messages, one non-default setting, one group. */
const topicDetails = (name: string, overrides: Partial<TopicDetails> = {}): TopicDetails => ({
  name,
  partitions: [0, 1, 2].map((partition) => ({ partition, startOffset: 0, endOffset: 40, leader: 1 })),
  config: [
    { name: "retention.ms", value: "86400000", isDefault: false, editable: true },
    { name: "cleanup.policy", value: "delete", isDefault: true, editable: true },
    { name: "max.message.bytes", value: "1048588", isDefault: true, editable: true },
    { name: "retention.bytes", value: "-1", isDefault: true, editable: true },
    { name: "segment.bytes", value: "1073741824", isDefault: true, editable: false },
  ],
  groups: [{ group: "billing", lag: 5 }],
  ...overrides,
});

/** A group reading "orders": two members, lag on partition 1 only. */
const groupDetails = (group: string, overrides: Partial<GroupDetails> = {}): GroupDetails => ({
  group,
  state: "Stable",
  members: [
    { memberId: "m-1", clientId: "billing-1", host: "/10.0.0.5", assignments: ["orders-0", "orders-1"] },
    { memberId: "m-2", clientId: "billing-2", host: "/10.0.0.6", assignments: ["orders-2"] },
  ],
  offsets: [
    { topic: "orders", partition: 0, committed: 40, end: 40, lag: 0 },
    { topic: "orders", partition: 1, committed: 35, end: 40, lag: 5 },
    { topic: "orders", partition: 2, committed: 40, end: 40, lag: 0 },
  ],
  ...overrides,
});

export const kafkaFixtures = {
  topics: [
    { name: "orders", partitions: 3, messages: 120 },
    { name: "audit", partitions: 1, messages: 0 },
  ] satisfies TopicSummary[],
  groups: [{ group: "billing", state: "Stable", members: 2, lag: 5 }] satisfies GroupSummary[],
  topicDetails,
  groupDetails,
};

const base = "/api/v1/services/kafka";

/** The Kafka API as the tests see it; later pages add their own handlers beside these. */
export const kafkaHandlers = [
  http.get(`${base}/topics`, () => HttpResponse.json(kafkaFixtures.topics)),
  http.get(`${base}/topics/:name`, ({ params }) => HttpResponse.json(topicDetails(String(params.name)))),
  http.get(`${base}/groups`, () => HttpResponse.json(kafkaFixtures.groups)),
  http.get(`${base}/groups/:group`, ({ params }) => HttpResponse.json(groupDetails(String(params.group)))),
];
