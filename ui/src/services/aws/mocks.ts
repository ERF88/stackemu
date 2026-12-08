import { HttpResponse, http } from "msw";
import type { Bucket, Queue, Table, Topic } from "./api";

export const awsFixtures = {
  buckets: [
    { name: "uploads", createdAt: "2026-12-01T10:00:00Z" },
    { name: "logs", createdAt: "2026-12-02T10:00:00Z" },
  ] satisfies Bucket[],
  queues: [
    {
      name: "jobs",
      url: "http://localhost:4566/000000000000/jobs",
      fifo: false,
      messages: 3,
      inFlight: 1,
      delayed: 0,
      attributes: {},
    },
  ] satisfies Queue[],
  topics: [
    { name: "alerts", arn: "arn:aws:sns:us-east-1:000000000000:alerts", fifo: false, subscriptions: 1 },
  ] satisfies Topic[],
  tables: [
    { name: "orders", status: "ACTIVE", itemCount: 12, partitionKey: { name: "id", type: "S" } },
  ] satisfies Table[],
};

/** An error as the platform sends it: problem+json with the kind in the type URN. */
export const problemResponse = (status: number, kind: string, detail: string) =>
  HttpResponse.json(
    { type: `urn:stackemu:problem:${kind}`, title: kind, status, detail },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );

const base = "/api/v1/services/aws";

/** The AWS API as the tests see it; later pages add their own handlers beside these. */
export const awsHandlers = [
  http.get(`${base}/s3/buckets`, () => HttpResponse.json(awsFixtures.buckets)),
  http.get(`${base}/sqs/queues`, () => HttpResponse.json(awsFixtures.queues)),
  http.get(`${base}/sns/topics`, () => HttpResponse.json(awsFixtures.topics)),
  http.get(`${base}/dynamodb/tables`, () => HttpResponse.json(awsFixtures.tables)),
];
