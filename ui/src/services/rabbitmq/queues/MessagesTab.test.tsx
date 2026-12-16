import { fireEvent, screen, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { expect, it } from "vitest";
import type { components } from "@/api/schema";
import { server } from "@/test/server";
import { renderWithProviders } from "@/testing/render";
import { MessagesTab } from "./MessagesTab";

type Peeked = components["schemas"]["PeekedMessage"];

const url = "/api/v1/services/rabbitmq/queues/orders%2Feu/messages/peek";
const message = (extra: Partial<Peeked> = {}): Peeked => ({
  exchange: "events",
  routingKey: "invoice.paid",
  redelivered: false,
  payload: { text: '{"id":1}', base64: false },
  payloadBytes: 8,
  truncated: false,
  headers: {},
  properties: {},
  ...extra,
});
/** Answers every read with `messages`, and records the bodies it received. */
const peeking = (messages: Peeked[]) => {
  const bodies: unknown[] = [];
  server.use(
    http.post(url, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(messages);
    }),
  );
  return bodies;
};

it("warnsBeforeReadingThatOrderMayChange", async () => {
  const bodies = peeking([message()]);
  renderWithProviders(<MessagesTab queue="orders/eu" />);

  expect(
    await screen.findByText(
      "Reading puts messages back in the queue marked as redelivered, and may change their order. Consumers connected right now can receive them.",
    ),
  ).toBeInTheDocument();
  expect(screen.getByLabelText("Number of messages")).toHaveValue(10);
  expect(bodies).toEqual([]); // nothing is read until the button is pressed

  fireEvent.click(screen.getByRole("button", { name: "Get messages" }));
  await screen.findByRole("button", { name: /invoice\.paid/ });
  expect(bodies).toEqual([{ count: 10 }]);
});

it("getsTheChosenCountAndShowsHeadersAndProperties", async () => {
  const bodies = peeking([
    message({
      headers: { trace: "abc-123" },
      properties: { contentType: "application/json", priority: 5 },
    }),
  ]);
  renderWithProviders(<MessagesTab queue="orders/eu" />);

  fireEvent.change(await screen.findByLabelText("Number of messages"), { target: { value: "3" } });
  fireEvent.click(screen.getByRole("button", { name: "Get messages" }));
  const row = await screen.findByRole("button", { name: /invoice\.paid/ });
  expect(bodies).toEqual([{ count: 3 }]);
  expect(row).toHaveTextContent('{"id":1}');
  expect(screen.queryByText("trace")).toBeNull(); // shown once the row is open

  fireEvent.click(row);

  expect(screen.getByText("trace").nextSibling).toHaveTextContent("abc-123");
  expect(screen.getByText("contentType").nextSibling).toHaveTextContent("application/json");
  expect(screen.getByText("priority").nextSibling).toHaveTextContent("5");
  expect(screen.getByText(/"id": 1/)).toBeInTheDocument(); // the JSON, pretty-printed
});

it("marksBinaryTruncatedAndRedeliveredMessages", async () => {
  peeking([
    message({ exchange: "amq.default", routingKey: "plain", redelivered: true }),
    message({ routingKey: "bin", payload: { text: "AAEC", base64: true }, payloadBytes: 3 }),
    message({
      routingKey: "big",
      payload: { text: "x".repeat(300), base64: false },
      payloadBytes: 61_440,
      truncated: true,
    }),
  ]);
  renderWithProviders(<MessagesTab queue="orders/eu" />);

  fireEvent.click(await screen.findByRole("button", { name: "Get messages" }));
  const plain = within(await screen.findByRole("button", { name: /plain/ }));
  const bin = within(screen.getByRole("button", { name: /bin/ }));
  const big = within(screen.getByRole("button", { name: /big/ }));

  expect(plain.getByText("(default exchange)")).toBeInTheDocument();
  expect(plain.getByText("redelivered")).toBeInTheDocument();
  expect(plain.queryByText("binary")).toBeNull();
  expect(bin.getByText("binary")).toBeInTheDocument();
  expect(bin.queryByText("redelivered")).toBeNull();
  expect(big.getByText("truncated (60 KiB)")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /big/ })).toHaveTextContent(`${"x".repeat(200)}…`);
});

it("readingAgainReplacesTheList", async () => {
  let call = 0;
  server.use(http.post(url, () => HttpResponse.json(++call === 1 ? [message({ routingKey: "first" })] : [])));
  renderWithProviders(<MessagesTab queue="orders/eu" />);

  fireEvent.click(await screen.findByRole("button", { name: "Get messages" }));
  await screen.findByRole("button", { name: /first/ });
  fireEvent.click(screen.getByRole("button", { name: "Get messages" }));

  expect(await screen.findByText("The queue has no messages.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /first/ })).toBeNull();
});
