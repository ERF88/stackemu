import { HttpResponse, http } from "msw";
import type { GroupSummary, TopicSummary } from "./api";

export const kafkaFixtures = {
  topics: [
    { name: "orders", partitions: 3, messages: 120 },
    { name: "audit", partitions: 1, messages: 0 },
  ] satisfies TopicSummary[],
  groups: [{ group: "billing", state: "Stable", members: 2, lag: 5 }] satisfies GroupSummary[],
};

const base = "/api/v1/services/kafka";

/** The Kafka API as the tests see it; later pages add their own handlers beside these. */
export const kafkaHandlers = [
  http.get(`${base}/topics`, () => HttpResponse.json(kafkaFixtures.topics)),
  http.get(`${base}/groups`, () => HttpResponse.json(kafkaFixtures.groups)),
];
