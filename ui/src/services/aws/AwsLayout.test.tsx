import { fireEvent, screen } from "@testing-library/react";
import { http } from "msw";
import { expect, it } from "vitest";
import { server } from "@/test/server";
import { renderWithProviders } from "@/testing/render";
import { AwsLayout } from "./AwsLayout";
import { awsFixtures, awsHandlers, problemResponse } from "./mocks";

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
