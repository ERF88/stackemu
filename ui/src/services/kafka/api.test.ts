import { expect, it } from "vitest";
import { topicStreamUrl } from "./api";

it("buildsTheStreamUrlOmittingEmptyParams", () => {
  expect(topicStreamUrl("a b/c", {})).toBe("/api/v1/services/kafka/topics/a%20b%2Fc/messages/stream");
  expect(topicStreamUrl("orders", { start: "offset", offset: 5, key: "", contains: "x y" })).toBe(
    "/api/v1/services/kafka/topics/orders/messages/stream?start=offset&offset=5&contains=x+y",
  );
  expect(topicStreamUrl("orders", { start: "timestamp", timestamp: 0 })).toContain("timestamp=0");
});
