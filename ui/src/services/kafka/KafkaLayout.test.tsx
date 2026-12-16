import { fireEvent, screen, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { beforeEach, expect, it } from "vitest";
import { platformIs, problemResponse } from "@/test/handlers";
import { server } from "@/test/server";
import { platform, service } from "@/testing/fixtures";
import { renderWithProviders } from "@/testing/render";
import { KafkaLayout } from "./KafkaLayout";
import { kafkaFixtures, kafkaHandlers } from "./mocks";

const kafkaIs = (status: "starting" | "failed" | "ready") =>
  platformIs(platform({ services: [service({ id: "kafka", displayName: "Kafka", status })] }));

beforeEach(() => server.use(kafkaIs("ready")));

it("listsTopicsWithPartitionsAndGroups", async () => {
  server.use(...kafkaHandlers);
  renderWithProviders(<KafkaLayout />, "/services/kafka");

  const orders = await screen.findByRole("link", { name: /^orders/ });
  expect(orders).toHaveAttribute("href", "/services/kafka/topics/orders");
  expect(orders).toHaveTextContent("3p");
  expect(screen.getByRole("link", { name: /^audit/ })).toHaveTextContent("1p");
  expect(screen.getByRole("link", { name: "billing" })).toHaveAttribute(
    "href",
    "/services/kafka/groups/billing",
  );
  expect(screen.getByRole("heading", { name: /Topics/ })).toHaveTextContent(`${kafkaFixtures.topics.length}`);
  expect(screen.getByRole("heading", { name: /Consumer groups/ })).toHaveTextContent(
    `${kafkaFixtures.groups.length}`,
  );
});

it("showsTheNotReadyStateWithTheCause", async () => {
  server.use(
    kafkaIs("starting"),
    http.get("/api/v1/services/kafka/*", () =>
      problemResponse(409, "service-not-ready", "Kafka is still starting"),
    ),
  );
  renderWithProviders(<KafkaLayout />, "/services/kafka");

  expect(await screen.findByRole("alert")).toHaveTextContent("Kafka is still starting");
  expect(screen.getByText("This page opens by itself once Kafka is ready.")).toBeInTheDocument();
});

it("aCreatedTopicOpensItsPage", async () => {
  server.use(
    ...kafkaHandlers,
    http.post("/api/v1/services/kafka/topics", () => new HttpResponse(null, { status: 201 })),
  );
  const { router } = renderWithProviders(<KafkaLayout />, "/services/kafka");
  fireEvent.click(await screen.findByRole("button", { name: "Create topic" }));
  fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "orders" } });
  fireEvent.click(screen.getByRole("button", { name: "Create" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/services/kafka/topics/orders"));
});
