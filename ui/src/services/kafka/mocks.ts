import { HttpResponse, http } from "msw";
import type { GroupSummary, TopicDetails, TopicSummary } from "./api";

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

export const kafkaFixtures = {
  topics: [
    { name: "orders", partitions: 3, messages: 120 },
    { name: "audit", partitions: 1, messages: 0 },
  ] satisfies TopicSummary[],
  groups: [{ group: "billing", state: "Stable", members: 2, lag: 5 }] satisfies GroupSummary[],
  topicDetails,
};

const base = "/api/v1/services/kafka";

/** The Kafka API as the tests see it; later pages add their own handlers beside these. */
export const kafkaHandlers = [
  http.get(`${base}/topics`, () => HttpResponse.json(kafkaFixtures.topics)),
  http.get(`${base}/topics/:name`, ({ params }) => HttpResponse.json(topicDetails(String(params.name)))),
  http.get(`${base}/groups`, () => HttpResponse.json(kafkaFixtures.groups)),
];
