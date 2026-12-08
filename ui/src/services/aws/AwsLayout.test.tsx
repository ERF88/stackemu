import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { beforeEach, expect, it } from "vitest";
import { FakeEventSource } from "@/test/event-source";
import { platformIs } from "@/test/handlers";
import { server } from "@/test/server";
import { platform, service } from "@/testing/fixtures";
import { renderWithProviders } from "@/testing/render";
import { AwsLayout } from "./AwsLayout";
import { awsFixtures, awsHandlers, problemResponse } from "./mocks";

const notReady = (detail: string) =>
  http.get("/api/v1/services/aws/*", () => problemResponse(409, "service-not-ready", detail));
const awsIs = (status: "starting" | "failed" | "ready", detail?: string) =>
  platformIs(
    platform({
      services: [service({ status, failure: detail ? { cause: "UNHEALTHY", detail } : undefined })],
    }),
  );

beforeEach(() => server.use(awsIs("ready")));
it("lists buckets, queues, topics and tables with counts", async () => {
  server.use(...awsHandlers);
  renderWithProviders(<AwsLayout />, "/services/aws");

  expect(await screen.findByRole("link", { name: "uploads" })).toHaveAttribute(
    "href",
    "/services/aws/s3/uploads",
  );
  expect(screen.getByRole("link", { name: "jobs" })).toHaveAttribute("href", "/services/aws/sqs/jobs");
  expect(screen.getByRole("link", { name: "alerts" })).toHaveAttribute("href", "/services/aws/sns/alerts");
  expect(screen.getByRole("link", { name: "orders" })).toHaveAttribute(
    "href",
    "/services/aws/dynamodb/orders",
  );
  expect(screen.getByRole("heading", { name: /S3/ })).toHaveTextContent(`${awsFixtures.buckets.length}`);
  expect(screen.getByRole("heading", { name: /SQS/ })).toHaveTextContent(`${awsFixtures.queues.length}`);
  expect(screen.getByRole("heading", { name: /SNS/ })).toHaveTextContent(`${awsFixtures.topics.length}`);
  expect(screen.getByRole("heading", { name: /DynamoDB/ })).toHaveTextContent(`${awsFixtures.tables.length}`);
});

it("AwsLayout shows the not-ready state", async () => {
  server.use(
    awsIs("starting"),
    http.get("/api/v1/services/aws/*", () =>
      problemResponse(409, "service-not-ready", "AWS is still starting"),
    ),
  );
  renderWithProviders(<AwsLayout />, "/services/aws");

  expect(await screen.findByRole("alert")).toHaveTextContent("AWS is still starting");
  expect(screen.getByRole("link", { name: "Back to the overview" })).toHaveAttribute("href", "/");
});

it("filter narrows every group", async () => {
  server.use(...awsHandlers);
  renderWithProviders(<AwsLayout />, "/services/aws");

  await screen.findByRole("link", { name: "uploads" });
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "ord" } });

  expect(screen.getByRole("link", { name: "orders" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "jobs" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "uploads" })).not.toBeInTheDocument();
  for (const group of [/S3/, /SQS/, /SNS/]) {
    expect(screen.getByRole("heading", { name: group })).toHaveTextContent("0");
  }
  expect(screen.getByRole("heading", { name: /DynamoDB/ })).toHaveTextContent("1");
});

it("shows the not-ready state without waiting for retries", async () => {
  let requests = 0;
  server.use(
    awsIs("starting"),
    http.get("/api/v1/services/aws/*", () => {
      requests++;
      return problemResponse(409, "service-not-ready", "AWS is still starting");
    }),
  );
  // the hooks carry their own retry policy, so this holds with the production default of retrying too
  const { queryClient } = renderWithProviders(<AwsLayout />, "/services/aws");
  queryClient.setDefaultOptions({ queries: { retry: 3 } });

  expect(await screen.findByRole("alert")).toHaveTextContent("AWS is still starting");
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(requests).toBe(4);
});

it("opens the create bucket dialog from the S3 group", async () => {
  server.use(...awsHandlers);
  renderWithProviders(<AwsLayout />, "/services/aws");

  await screen.findByRole("link", { name: "uploads" });
  fireEvent.click(screen.getByRole("button", { name: "Create S3 buckets" }));

  expect(await screen.findByRole("dialog")).toHaveTextContent("Create bucket");
});

it("opens by itself once AWS turns ready", async () => {
  server.use(awsIs("starting"), notReady("AWS is starting"));
  renderWithProviders(<AwsLayout />, "/services/aws");

  expect(await screen.findByRole("alert")).toHaveTextContent("AWS is starting");
  expect(screen.getByRole("alert")).toHaveTextContent("This page opens by itself once AWS is ready.");
  server.use(...awsHandlers);
  act(() => FakeEventSource.latest().emit("service-state", service({ status: "ready" })));

  expect(await screen.findByRole("link", { name: "uploads" })).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("tells how to declare AWS when stackemu.yaml has no aws section", async () => {
  server.use(platformIs(platform({ services: [] })), notReady("AWS is not declared in stackemu.yaml"));
  renderWithProviders(<AwsLayout />, "/services/aws");

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("AWS is not declared in stackemu.yaml");
  expect(await screen.findByText(/Add an aws: section to stackemu.yaml/)).toBeInTheDocument();
});

it("points to the overview when AWS failed", async () => {
  server.use(
    awsIs("failed", "host port 4566 is already in use"),
    notReady("AWS failed: host port 4566 is already in use"),
  );
  renderWithProviders(<AwsLayout />, "/services/aws");

  expect(await screen.findByRole("alert")).toHaveTextContent("AWS failed: host port 4566 is already in use");
  expect(await screen.findByText(/See the overview for what went wrong/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Back to the overview" })).toHaveAttribute("href", "/");
});

it("keeps the other groups when one list fails", async () => {
  server.use(
    http.get("/api/v1/services/aws/s3/buckets", () => problemResponse(502, "service-error", "S3 broke")),
    ...awsHandlers,
  );
  renderWithProviders(<AwsLayout />, "/services/aws");

  // a 5xx is tried once more before it counts
  expect(await screen.findByRole("alert", {}, { timeout: 3000 })).toHaveTextContent("S3 buckets: S3 broke");
  expect(screen.getByRole("link", { name: "jobs" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "orders" })).toBeInTheDocument();
});

it("creates a bucket by name", async () => {
  const created: { body: unknown; type: string | null }[] = [];
  server.use(
    ...awsHandlers,
    http.post("/api/v1/services/aws/s3/buckets", async ({ request }) => {
      created.push({ body: await request.json(), type: request.headers.get("Content-Type") });
      return HttpResponse.json({ name: "reports", createdAt: "2026-12-08T10:00:00Z" }, { status: 201 });
    }),
  );
  renderWithProviders(<AwsLayout />, "/services/aws");
  await screen.findByRole("link", { name: "uploads" });
  fireEvent.click(screen.getByRole("button", { name: "Create S3 buckets" }));

  fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "reports" } });
  fireEvent.click(screen.getByRole("button", { name: "Create" }));

  await waitFor(() => expect(created).toEqual([{ body: { name: "reports" }, type: "application/json" }]));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

it("shows why a queue could not be created, and forgets it when the dialog closes", async () => {
  server.use(
    ...awsHandlers,
    http.post("/api/v1/services/aws/sqs/queues", () =>
      problemResponse(400, "invalid-request", "Queue name is invalid"),
    ),
  );
  renderWithProviders(<AwsLayout />, "/services/aws");
  await screen.findByRole("link", { name: "jobs" });
  fireEvent.click(screen.getByRole("button", { name: "Create SQS queues" }));

  const dialog = await screen.findByRole("dialog");
  expect(dialog).toHaveTextContent("End the name with .fifo for a FIFO queue.");
  fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "X" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent("Queue name is invalid");

  fireEvent.keyDown(dialog, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: "Create SQS queues" }));
  expect(within(await screen.findByRole("dialog")).queryByRole("alert")).not.toBeInTheDocument();
});
