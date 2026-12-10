import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { expect, it } from "vitest";
import { problemResponse } from "@/test/handlers";
import { server } from "@/test/server";
import { renderWithProviders } from "@/testing/render";
import type { Topic } from "../api";
import { awsFixtures } from "../mocks";
import { TopicPage } from "./TopicPage";

const base = "/api/v1/services/aws/sns/topics";
const subscription = {
  arn: "arn:aws:sns:us-east-1:000000000000:alerts:1",
  protocol: "sqs",
  endpoint: "arn:aws:sqs:us-east-1:000000000000:jobs",
};
const serve = (subscriptions = [subscription], topic: Topic = awsFixtures.topics[0] as Topic) =>
  server.use(
    http.get(base, () => HttpResponse.json([topic])),
    http.get(`${base}/${topic.name}/subscriptions`, () => HttpResponse.json(subscriptions)),
    http.get("/api/v1/services/aws/sqs/queues", () => HttpResponse.json(awsFixtures.queues)),
  );

it("listsSubscriptions", async () => {
  serve();
  renderWithProviders(<TopicPage topic="alerts" />);

  expect(await screen.findByText(subscription.endpoint)).toBeInTheDocument();
  expect(screen.getByText("sqs")).toBeInTheDocument();
});

it("subscribesASelectedQueue", async () => {
  const bodies: unknown[] = [];
  serve([]);
  server.use(
    http.post(`${base}/alerts/subscriptions`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(subscription, { status: 201 });
    }),
  );
  renderWithProviders(<TopicPage topic="alerts" />);
  fireEvent.click(await screen.findByRole("button", { name: "Subscribe a queue" }));
  const dialog = await screen.findByRole("dialog");
  await within(dialog).findByRole("option", { name: "jobs" });

  fireEvent.change(within(dialog).getByLabelText("Queue"), { target: { value: "jobs" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Subscribe" }));

  await waitFor(() => expect(bodies).toEqual([{ queue: "jobs" }]));
});

it("structuredPublishSendsJsonFlag", async () => {
  const bodies: unknown[] = [];
  serve();
  server.use(
    http.post(`${base}/alerts/messages`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({ messageId: "id-1" });
    }),
  );
  renderWithProviders(<TopicPage topic="alerts" />);
  fireEvent.click(await screen.findByLabelText("Structured (JSON per protocol)"));
  fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "hi" } });
  fireEvent.click(screen.getByRole("button", { name: "Publish" }));

  await waitFor(() => expect(bodies).toHaveLength(1));
  expect(bodies[0]).toEqual({
    message: '{"default": ""}',
    subject: "hi",
    structured: true,
    attributes: {},
  });
  expect(await screen.findByText("Published message id-1")).toBeInTheDocument();
});

it("showsTheServerErrorWhenDefaultIsMissing", async () => {
  serve();
  server.use(
    http.post(`${base}/alerts/messages`, () =>
      problemResponse(400, "invalid-request", "Invalid parameter: Message Structure - No default entry"),
    ),
  );
  renderWithProviders(<TopicPage topic="alerts" />);
  fireEvent.click(await screen.findByLabelText("Structured (JSON per protocol)"));
  fireEvent.click(screen.getByRole("button", { name: "Publish" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("No default entry");
});

it("aFailedUnsubscribeErrorStaysInItsOwnDialog", async () => {
  const other = {
    ...subscription,
    arn: `${subscription.arn}:2`,
    endpoint: "arn:aws:sqs:us-east-1:000000000000:other",
  };
  serve([subscription, other]);
  server.use(
    http.delete("/api/v1/services/aws/sns/subscriptions", () =>
      problemResponse(409, "conflict", "Cannot unsubscribe"),
    ),
  );
  renderWithProviders(<TopicPage topic="alerts" />);
  const buttons = await screen.findAllByRole("button", { name: "Unsubscribe" });

  fireEvent.click(buttons[0] as HTMLElement);
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Unsubscribe" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Cannot unsubscribe");
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

  fireEvent.click(screen.getAllByRole("button", { name: "Unsubscribe" })[1] as HTMLElement);
  await screen.findByRole("dialog");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

  fireEvent.click(screen.getAllByRole("button", { name: "Unsubscribe" })[0] as HTMLElement);
  await screen.findByRole("dialog");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("needs a trimmed group id before publishing to a FIFO topic", async () => {
  const fifo = { ...(awsFixtures.topics[0] as Topic), name: "alerts.fifo", fifo: true };
  const bodies: unknown[] = [];
  serve([], fifo);
  server.use(
    http.post(`${base}/alerts.fifo/messages`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({ messageId: "id-2" });
    }),
  );
  renderWithProviders(<TopicPage topic="alerts.fifo" />);

  const publish = await screen.findByRole("button", { name: "Publish" });
  expect(screen.getByText("FIFO topics need a message group ID.")).toBeInTheDocument();
  expect(publish).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Message group ID"), { target: { value: " g1 " } });
  fireEvent.click(publish);

  await waitFor(() => expect(bodies).toHaveLength(1));
  expect(bodies[0]).toMatchObject({ groupId: "g1" });
});

it("publishes typed attributes and skips blank rows", async () => {
  const bodies: unknown[] = [];
  serve();
  server.use(
    http.post(`${base}/alerts/messages`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({ messageId: "id-3" });
    }),
  );
  renderWithProviders(<TopicPage topic="alerts" />);
  const add = await screen.findByRole("button", { name: "Add attribute" });
  fireEvent.click(add);
  fireEvent.click(add);

  fireEvent.change(screen.getAllByLabelText("Attribute name")[0] as HTMLElement, { target: { value: "n" } });
  fireEvent.change(screen.getAllByLabelText("Attribute type")[0] as HTMLElement, {
    target: { value: "Number" },
  });
  fireEvent.change(screen.getAllByLabelText("Attribute value")[0] as HTMLElement, { target: { value: "5" } });
  fireEvent.click(screen.getByRole("button", { name: "Publish" }));

  await waitFor(() => expect(bodies).toHaveLength(1));
  expect(bodies[0]).toMatchObject({ attributes: { n: { type: "Number", value: "5" } } });
});

it("unsubscribes and deletes the topic", async () => {
  const deleted: string[] = [];
  serve();
  server.use(
    http.delete("/api/v1/services/aws/sns/subscriptions", ({ request }) => {
      deleted.push(new URL(request.url).searchParams.get("arn") ?? "");
      return new HttpResponse(null, { status: 204 });
    }),
    http.delete(`${base}/alerts`, () => {
      deleted.push("topic");
      return new HttpResponse(null, { status: 204 });
    }),
  );
  renderWithProviders(<TopicPage topic="alerts" />);

  fireEvent.click(await screen.findByRole("button", { name: "Unsubscribe" }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Unsubscribe" }));
  await waitFor(() => expect(deleted).toEqual([subscription.arn]));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

  fireEvent.click(screen.getByRole("button", { name: "Delete topic" }));
  const dialog = within(await screen.findByRole("dialog"));
  fireEvent.change(dialog.getByRole("textbox"), { target: { value: "alerts" } });
  fireEvent.click(dialog.getByRole("button", { name: "Delete topic" }));
  await waitFor(() => expect(deleted).toEqual([subscription.arn, "topic"]));
});
