import { expect, it } from "vitest";
import { exchangePath, queuePath } from "./api";

it("buildsPathsWithTheNameAsOneSegment", () => {
  expect(queuePath("orders/eu")).toBe("/services/rabbitmq/queues/orders%2Feu");
  expect(queuePath("pedidos ção #1")).toBe("/services/rabbitmq/queues/pedidos%20%C3%A7%C3%A3o%20%231");
  expect(exchangePath("amq.default")).toBe("/services/rabbitmq/exchanges/amq.default");
  expect(exchangePath("a*b%")).toBe("/services/rabbitmq/exchanges/a*b%25");
});
