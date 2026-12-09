import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { useState } from "react";
import { expect, it } from "vitest";
import { server } from "@/test/server";
import { renderWithProviders } from "@/testing/render";
import type { Queue } from "../api";
import { awsFixtures } from "../mocks";
import { QueuePage } from "./QueuePage";

const base = "/api/v1/services/aws/sqs/queues";
const queue = (overrides: Partial<Queue> = {}) =>
  ({
    ...awsFixtures.queues[0],
    attributes: { VisibilityTimeout: "30", DelaySeconds: "0" },
    ...overrides,
  }) as Queue;
const message = (id: string, body: string) => ({
  messageId: id,
  receiptHandle: `handle-${id}`,
  body,
  attributes: {},
  messageAttributes: {},
});
const serve = (q: Queue) => server.use(http.get(`${base}/${q.name}`, () => HttpResponse.json(q)));
function Harness() {
  const [name, setName] = useState("jobs");
  return (
    <>
      <button type="button" onClick={() => setName("other")}>
        go
      </button>
      <QueuePage queue={name} />
    </>
  );
}

const tab = (name: string) => fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });

it("showsCountsAndDeadLetterLink", async () => {
  serve(queue({ deadLetter: { queueName: "jobs-dlq", maxReceiveCount: 5 } }));
  renderWithProviders(<QueuePage queue="jobs" />);

  expect(await screen.findByText("3")).toBeInTheDocument();
  expect(screen.getByText("In flight").nextSibling).toHaveTextContent("1");
  const link = screen.getByRole("link", { name: /jobs-dlq/ });
  expect(link.getAttribute("href")).toBe("/services/aws/sqs/jobs-dlq");
});

it("peekSendsVisibilityTimeoutZero", async () => {
  const requests: unknown[] = [];
  serve(queue());
  server.use(
    http.post(`${base}/jobs/messages/receive`, async ({ request }) => {
      requests.push(await request.json());
      return HttpResponse.json([message("m1", '{"a":1}')]);
    }),
  );
  renderWithProviders(<QueuePage queue="jobs" />);
  await screen.findByRole("button", { name: "Peek" });

  fireEvent.change(screen.getByLabelText("Maximum messages"), { target: { value: "4" } });
  fireEvent.click(screen.getByRole("button", { name: "Peek" }));

  expect(await screen.findByText("m1")).toBeInTheDocument();
  expect(requests).toEqual([{ max: 4, visibilityTimeout: 0 }]);
  fireEvent.click(screen.getByRole("button", { name: "Receive" }));
  await waitFor(() => expect(requests[1]).toEqual({ max: 4, visibilityTimeout: 30 }));
});

it("fifoSendRequiresGroupId", async () => {
  const sent: unknown[] = [];
  serve(queue({ name: "orders.fifo", fifo: true }));
  server.use(
    http.post(`${base}/orders.fifo/messages`, async ({ request }) => {
      sent.push(await request.json());
      return HttpResponse.json({ messageId: "id-1" });
    }),
  );
  renderWithProviders(<QueuePage queue="orders.fifo" />);
  await screen.findByRole("tab", { name: "Send" });
  tab("Send");

  const button = await screen.findByRole("button", { name: "Send message" });
  expect(button).toBeDisabled();
  expect(screen.getByText("FIFO queues need a message group ID.")).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText("Message group ID"), { target: { value: "g1" } });
  expect(button).toBeEnabled();
  fireEvent.click(button);

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatchObject({ attributes: {}, groupId: "g1" });
  expect(await screen.findByText("Sent message id-1")).toBeInTheDocument();
});

it("deletesAReceivedMessage", async () => {
  const handles: (string | null)[] = [];
  serve(queue());
  server.use(
    http.post(`${base}/jobs/messages/receive`, () =>
      HttpResponse.json([message("m1", "one"), message("m2", "two")]),
    ),
    http.delete(`${base}/jobs/messages`, ({ request }) => {
      handles.push(new URL(request.url).searchParams.get("receiptHandle"));
      return new HttpResponse(null, { status: 204 });
    }),
  );
  renderWithProviders(<QueuePage queue="jobs" />);
  fireEvent.click(await screen.findByRole("button", { name: "Receive" }));
  await screen.findByText("m2");

  const second = screen.getByText("m2").closest("li") as HTMLElement;
  fireEvent.click(within(second).getByRole("button", { name: "Delete" }));

  await waitFor(() => expect(screen.queryByText("m2")).not.toBeInTheDocument());
  expect(handles).toEqual(["handle-m2"]);
  expect(screen.getByText("m1")).toBeInTheDocument();
});

it("settingsSavesOnlyChangedAttributes", async () => {
  const patches: unknown[] = [];
  serve(queue());
  server.use(
    http.patch(`${base}/jobs`, async ({ request }) => {
      patches.push(await request.json());
      return HttpResponse.json(queue({ attributes: { VisibilityTimeout: "60", DelaySeconds: "0" } }));
    }),
  );
  renderWithProviders(<QueuePage queue="jobs" />);
  await screen.findByRole("tab", { name: "Settings" });
  tab("Settings");

  const save = await screen.findByRole("button", { name: "Save changes" });
  expect(save).toBeDisabled();
  fireEvent.change(screen.getByLabelText(/Visibility timeout/), { target: { value: "60" } });
  fireEvent.click(save);

  await waitFor(() => expect(patches).toEqual([{ attributes: { VisibilityTimeout: "60" } }]));
});

it("purgesWithAJsonContentType", async () => {
  const types: (string | null)[] = [];
  serve(queue());
  server.use(
    http.post(`${base}/jobs/purge`, ({ request }) => {
      types.push(request.headers.get("Content-Type"));
      return new HttpResponse(null, { status: 204 });
    }),
  );
  renderWithProviders(<QueuePage queue="jobs" />);
  fireEvent.click(await screen.findByRole("button", { name: "Purge queue" }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Purge queue" }));

  await waitFor(() => expect(types).toEqual(["application/json"]));
});

it("addingOrRemovingAnAttributeDoesNotSend", async () => {
  let sent = 0;
  serve(queue({ name: "orders.fifo", fifo: true }));
  server.use(
    http.post(`${base}/orders.fifo/messages`, () => {
      sent++;
      return HttpResponse.json({ messageId: "x" });
    }),
  );
  renderWithProviders(<QueuePage queue="orders.fifo" />);
  await screen.findByRole("tab", { name: "Send" });
  tab("Send");

  fireEvent.click(await screen.findByRole("button", { name: "Add attribute" }));
  fireEvent.click(await screen.findByRole("button", { name: "Remove attribute" }));

  expect(screen.queryByLabelText("Attribute name")).not.toBeInTheDocument();
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(sent).toBe(0);
});

it("movingToAnotherQueueResetsTheState", async () => {
  const handles: string[] = [];
  serve(queue());
  serve(queue({ name: "other" }));
  server.use(
    http.post(`${base}/jobs/messages/receive`, () => HttpResponse.json([message("m1", "one")])),
    http.delete(`${base}/other/messages`, () => {
      handles.push("wrong queue");
      return new HttpResponse(null, { status: 204 });
    }),
  );
  renderWithProviders(<Harness />);
  fireEvent.click(await screen.findByRole("button", { name: "Receive" }));
  await screen.findByText("m1");

  fireEvent.click(screen.getByRole("button", { name: "go" }));

  await screen.findByRole("region", { name: "other" });
  expect(screen.queryByText("m1")).not.toBeInTheDocument();
  expect(handles).toEqual([]);
});

it("keeps what is typed in maximum messages and clamps it on blur", async () => {
  const requests: unknown[] = [];
  serve(queue());
  server.use(
    http.post(`${base}/jobs/messages/receive`, async ({ request }) => {
      requests.push(await request.json());
      return HttpResponse.json([]);
    }),
  );
  renderWithProviders(<QueuePage queue="jobs" />);
  await screen.findByRole("button", { name: "Peek" });
  const input = screen.getByLabelText("Maximum messages");

  fireEvent.change(input, { target: { value: "" } });
  expect(input).toHaveValue(null);
  fireEvent.change(input, { target: { value: "5" } });
  expect(input).toHaveValue(5);
  fireEvent.change(input, { target: { value: "25" } });
  fireEvent.blur(input);
  expect(input).toHaveValue(10);
  fireEvent.change(input, { target: { value: "0" } });
  fireEvent.click(screen.getByRole("button", { name: "Peek" }));

  await waitFor(() => expect(requests).toEqual([{ max: 1, visibilityTimeout: 0 }]));
});
