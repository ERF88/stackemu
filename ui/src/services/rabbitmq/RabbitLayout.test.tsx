import { QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { beforeEach, expect, it } from "vitest";
import { platformIs, problemResponse } from "@/test/handlers";
import { server } from "@/test/server";
import { platform, service } from "@/testing/fixtures";
import { renderWithProviders, testQueryClient } from "@/testing/render";
import { rabbitFixtures, rabbitHandlers } from "./mocks";
import { QueuePage } from "./queues/QueuePage";
import { RabbitLayout } from "./RabbitLayout";

const rabbitIs = (status: "starting" | "failed" | "ready") =>
  platformIs(platform({ services: [service({ id: "rabbitmq", displayName: "RabbitMQ", status })] }));

beforeEach(() => server.use(rabbitIs("ready")));

it("listsQueuesWithReadyCountsAndExchangesWithTypes", async () => {
  server.use(...rabbitHandlers);
  renderWithProviders(<RabbitLayout />, "/services/rabbitmq");

  const invoices = await screen.findByRole("link", { name: /^invoices/ });
  expect(invoices).toHaveAttribute("href", "/services/rabbitmq/queues/invoices");
  expect(invoices).toHaveTextContent("12");
  expect(screen.getByRole("link", { name: /^events/ })).toHaveTextContent("topic");
  expect(screen.getByRole("link", { name: /^\(default exchange\)/ })).toHaveAttribute(
    "href",
    "/services/rabbitmq/exchanges/amq.default",
  );
  expect(screen.getByRole("heading", { name: /Queues/ })).toHaveTextContent(
    `${rabbitFixtures.queues.length}`,
  );
  expect(screen.getByRole("heading", { name: /Exchanges/ })).toHaveTextContent(
    `${rabbitFixtures.exchanges.length}`,
  );
});

it("showsTheNotReadyStateWithTheCause", async () => {
  server.use(
    rabbitIs("starting"),
    http.get("/api/v1/services/rabbitmq/*", () =>
      problemResponse(409, "service-not-ready", "RabbitMQ is still starting"),
    ),
  );
  renderWithProviders(<RabbitLayout />, "/services/rabbitmq");

  expect(await screen.findByRole("alert")).toHaveTextContent("RabbitMQ is still starting");
  expect(screen.getByText("This page opens by itself once RabbitMQ is ready.")).toBeInTheDocument();
});

/** The layout with the queue page as its child route, as the app's routes arrange them. */
function renderConsole(path: string) {
  const root = createRootRoute();
  const layout = createRoute({
    getParentRoute: () => root,
    path: "/services/rabbitmq",
    component: RabbitLayout,
  });
  const queue = createRoute({
    getParentRoute: () => layout,
    path: "queues/$queue",
    component: function QueueRoute() {
      return <QueuePage queue={queue.useParams().queue} tab="overview" onTabChange={() => {}} />;
    },
  });
  const router = createRouter({
    routeTree: root.addChildren([layout.addChildren([queue])]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  return render(
    <QueryClientProvider client={testQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

it("queueLinksEncodeOddNames", async () => {
  server.use(...rabbitHandlers);
  renderConsole("/services/rabbitmq");

  const link = await screen.findByRole("link", { name: /^orders\/eu/ });
  expect(link).toHaveAttribute("href", "/services/rabbitmq/queues/orders%2Feu");
  fireEvent.click(link);
  expect(await screen.findByRole("heading", { level: 1, name: "orders/eu" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /^orders\/eu/ })).toHaveAttribute("aria-current", "page");
});

it("theCreateButtonsAreNamedAfterWhatTheyCreate", async () => {
  server.use(...rabbitHandlers);
  renderWithProviders(<RabbitLayout />, "/services/rabbitmq");
  expect(await screen.findByRole("button", { name: "Create queue" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Create exchange" })).toBeInTheDocument();
});

it("aCreatedQueueOpensItsPageEvenWithASlashInItsName", async () => {
  server.use(
    ...rabbitHandlers,
    http.post("/api/v1/services/rabbitmq/queues", () => new HttpResponse(null, { status: 201 })),
  );
  const { router } = renderWithProviders(<RabbitLayout />, "/services/rabbitmq");
  fireEvent.click(await screen.findByRole("button", { name: "Create queue" }));
  fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "a/b#1" } });
  fireEvent.click(screen.getByRole("button", { name: "Create" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/services/rabbitmq/queues/a%2Fb%231"));
});
