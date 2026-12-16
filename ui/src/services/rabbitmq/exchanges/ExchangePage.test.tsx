import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { expect, it } from "vitest";
import { problemResponse } from "@/test/handlers";
import { server } from "@/test/server";
import { renderWithProviders } from "@/testing/render";
import { rabbitFixtures, rabbitHandlers } from "../mocks";
import { CreateExchangeDialog } from "./CreateExchangeDialog";
import { ExchangePage } from "./ExchangePage";

const base = "/api/v1/services/rabbitmq";

it("showsBindingsAndAddsOneToAQueue", async () => {
  const posted: unknown[] = [];
  server.use(
    ...rabbitHandlers,
    http.post(`${base}/bindings`, async ({ request }) => {
      posted.push(await request.json());
      return HttpResponse.json(
        { exchange: "events", queue: "invoices", routingKey: "invoice.paid", propertiesKey: "invoice.paid" },
        { status: 201 },
      );
    }),
  );
  renderWithProviders(<ExchangePage exchange="events" />);

  const header = (await screen.findByRole("heading", { name: "events" })).closest("header");
  expect(header).toHaveTextContent("topic");
  expect(header).toHaveTextContent("durable");
  expect(screen.getByText("Publish-in rate").nextSibling).toHaveTextContent("0.4/s");
  expect(await screen.findByRole("row", { name: /orders\/eu/ })).toHaveTextContent("invoice.#");

  fireEvent.click(screen.getByRole("button", { name: "Add binding" }));
  const dialog = within(await screen.findByRole("dialog"));
  await dialog.findByRole("option", { name: "invoices" });
  fireEvent.change(dialog.getByLabelText("Queue"), { target: { value: "invoices" } });
  fireEvent.change(dialog.getByLabelText("Routing key"), { target: { value: "invoice.paid" } });
  fireEvent.click(dialog.getByRole("button", { name: "Add" }));

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(posted).toEqual([{ exchange: "events", queue: "invoices", routingKey: "invoice.paid" }]);
});

it("theDefaultExchangeCannotBeDeletedOrBound", async () => {
  server.use(...rabbitHandlers);
  renderWithProviders(<ExchangePage exchange="amq.default" />);

  expect(await screen.findByRole("heading", { name: "(default exchange)" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Publish" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Delete exchange" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Add binding" })).toBeNull();
  expect(screen.queryByRole("table")).toBeNull();
});

it("aReservedExchangeCannotBeDeletedEither", async () => {
  server.use(...rabbitHandlers);
  renderWithProviders(<ExchangePage exchange="amq.topic" />);

  await screen.findByRole("heading", { name: "amq.topic" });
  expect(screen.queryByRole("button", { name: "Delete exchange" })).toBeNull();
  expect(screen.getByRole("button", { name: "Add binding" })).toBeInTheDocument();
});

it("deleteExchangeNeedsItsName", async () => {
  let deleted = false;
  let lists = 0;
  server.use(
    http.get(`${base}/exchanges`, () => {
      lists++;
      return HttpResponse.json(rabbitFixtures.exchanges);
    }),
    ...rabbitHandlers,
    http.delete(`${base}/exchanges/events`, () => {
      deleted = true;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const { router } = renderWithProviders(
    <ExchangePage exchange="events" />,
    "/services/rabbitmq/exchanges/events",
  );
  await screen.findByRole("heading", { name: "events" });
  await waitFor(() => expect(lists).toBe(1));
  const before = lists;

  fireEvent.click(screen.getByRole("button", { name: "Delete exchange" }));
  const dialog = within(await screen.findByRole("dialog"));
  const confirm = dialog.getByRole("button", { name: "Delete exchange" });
  expect(confirm).toBeDisabled();
  fireEvent.change(dialog.getByLabelText("Type events to confirm"), { target: { value: "events" } });
  fireEvent.click(confirm);

  await waitFor(() => expect(deleted).toBe(true));
  await waitFor(() => expect(router.state.location.pathname).toBe("/services/rabbitmq"));
  await waitFor(() => expect(lists).toBeGreaterThan(before)); // the list is read again at once
});

it("publishFromTheHeaderTargetsTheExchange", async () => {
  server.use(...rabbitHandlers);
  renderWithProviders(<ExchangePage exchange="events" />);
  await screen.findByRole("heading", { name: "events" });

  fireEvent.click(screen.getByRole("button", { name: "Publish" }));

  const dialog = within(await screen.findByRole("dialog"));
  expect(dialog.getByRole("heading", { name: "Publish to events" })).toBeInTheDocument();
  expect(dialog.getByLabelText("Routing key")).toHaveValue("");
});

it("createExchangeSendsItsType", async () => {
  const bodies: unknown[] = [];
  server.use(
    http.post(`${base}/exchanges`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(rabbitFixtures.exchangeDetails("audit"), { status: 201 });
    }),
  );
  let open = true;
  renderWithProviders(
    <CreateExchangeDialog open onOpenChange={(next) => (open = next)} onCreated={() => {}} />,
  );

  const dialog = within(await screen.findByRole("dialog"));
  expect(dialog.getByLabelText("Type")).toHaveValue("direct");
  expect(dialog.getByRole("checkbox", { name: "Durable" })).toBeChecked();
  expect(
    within(dialog.getByLabelText("Type"))
      .getAllByRole("option")
      .map((o) => o.textContent),
  ).toEqual(["direct", "fanout", "topic", "headers"]);
  fireEvent.change(dialog.getByLabelText("Name"), { target: { value: "audit" } });
  fireEvent.change(dialog.getByLabelText("Type"), { target: { value: "fanout" } });
  fireEvent.click(dialog.getByRole("button", { name: "Create" }));

  await waitFor(() => expect(open).toBe(false));
  expect(bodies).toEqual([{ name: "audit", type: "fanout", durable: true }]);
});

it("anUnbindErrorGoesAwayWhenTheBindingLeavesTheList", async () => {
  let gone = false;
  server.use(
    http.get(`${base}/exchanges/events`, () =>
      HttpResponse.json(rabbitFixtures.exchangeDetails("events", gone ? { bindings: [] } : {})),
    ),
    http.delete(`${base}/bindings`, () => problemResponse(404, "not-found", "Binding not found")),
    ...rabbitHandlers,
  );
  const { queryClient } = renderWithProviders(<ExchangePage exchange="events" />);
  const row = within(await screen.findByRole("row", { name: /invoices/ }));
  fireEvent.click(row.getByRole("button", { name: /^Remove binding/ }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Binding not found");

  gone = true; // someone else removed it
  await queryClient.invalidateQueries();
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
});
