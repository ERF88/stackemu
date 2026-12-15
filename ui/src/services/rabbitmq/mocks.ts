import { HttpResponse, http } from "msw";
import type { ExchangeDetails, ExchangeSummary, QueueDetails, QueueSummary } from "./api";

const emptyQueue: QueueSummary = {
  name: "",
  type: "classic",
  durable: true,
  ready: 0,
  unacknowledged: 0,
  consumers: 0,
  publishRate: 0,
  deliverRate: 0,
};

const queues: QueueSummary[] = [
  {
    name: "invoices",
    type: "classic",
    durable: true,
    ready: 12,
    unacknowledged: 0,
    consumers: 1,
    publishRate: 0.4,
    deliverRate: 0.4,
  },
  {
    name: "orders/eu",
    type: "quorum",
    durable: true,
    ready: 3,
    unacknowledged: 1,
    consumers: 0,
    publishRate: 0,
    deliverRate: 0,
  },
];

const exchanges = [
  { name: "amq.default", type: "direct", durable: true },
  { name: "events", type: "topic", durable: true },
] satisfies ExchangeSummary[];

/** A queue as the API describes it: bound to "events" by one routing key. */
const queueDetails = (name: string, overrides: Partial<QueueDetails> = {}): QueueDetails => ({
  summary: queues.find((queue) => queue.name === name) ?? { ...emptyQueue, name },
  arguments: { "x-queue-type": "classic" },
  bindings: [{ exchange: "events", queue: name, routingKey: "invoice.#", propertiesKey: "invoice.#" }],
  ...overrides,
});

/** An exchange as the API describes it: bound to every queue by one routing key. */
const exchangeDetails = (name: string, overrides: Partial<ExchangeDetails> = {}): ExchangeDetails => ({
  summary: exchanges.find((exchange) => exchange.name === name) ?? { name, type: "topic", durable: true },
  publishInRate: 0.4,
  bindings: queues.map(({ name: queue }) => ({
    exchange: name,
    queue,
    routingKey: "invoice.#",
    propertiesKey: "invoice.#",
  })),
  ...overrides,
});

export const rabbitFixtures = { queues, exchanges, queueDetails, exchangeDetails };

const base = "/api/v1/services/rabbitmq";

/** The RabbitMQ API as the tests see it; later pages add their own handlers beside these. */
export const rabbitHandlers = [
  http.get(`${base}/queues`, () => HttpResponse.json(queues)),
  http.get(`${base}/queues/:name`, ({ params }) => HttpResponse.json(queueDetails(String(params.name)))),
  http.get(`${base}/exchanges`, () => HttpResponse.json(exchanges)),
  http.get(`${base}/exchanges/:name`, ({ params }) =>
    HttpResponse.json(exchangeDetails(String(params.name))),
  ),
];
