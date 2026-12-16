import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { problemResponse } from "@/test/handlers";
import { server } from "@/test/server";
import { renderWithProviders } from "@/testing/render";
import { rabbitKeys } from "../api";
import { rabbitFixtures, rabbitHandlers } from "../mocks";
import { CreateQueueDialog } from "./CreateQueueDialog";
import { QueuePage, type QueueTab } from "./QueuePage";

const base = "/api/v1/services/rabbitmq";

function Harness({ queue = "invoices" }: { queue?: string }) {
  const [tab, setTab] = useState<QueueTab>("overview");
  return <QueuePage queue={queue} tab={tab} onTabChange={setTab} />;
}

/** The create dialog with something that opens it again. */
function Opener() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        open
      </button>
      <CreateQueueDialog open={open} onOpenChange={setOpen} onCreated={() => {}} />
    </>
  );
}

const openTab = (name: string) => fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });
const metric = (label: string) => screen.getByText(label).nextSibling;

afterEach(() => vi.useRealTimers());

it("showsCountsAndRates", async () => {
  server.use(
    http.get(`${base}/queues/invoices`, () =>
      HttpResponse.json(
        rabbitFixtures.queueDetails("invoices", {
          summary: {
            ...rabbitFixtures.queueDetails("invoices").summary,
            ready: 12,
            unacknowledged: 2,
            consumers: 3,
            publishRate: 0.4,
            deliverRate: 5,
          },
          arguments: { "x-queue-type": "classic", "x-max-length": 100 },
        }),
      ),
    ),
    ...rabbitHandlers,
  );
  renderWithProviders(<Harness />);

  expect(await screen.findByRole("heading", { name: "invoices" })).toBeInTheDocument();
  const header = screen.getByRole("heading", { name: "invoices" }).closest("header");
  expect(header).toHaveTextContent("classic");
  expect(header).toHaveTextContent("durable");
  expect(metric("Ready")).toHaveTextContent("12");
  expect(metric("Unacknowledged")).toHaveTextContent("2");
  expect(metric("Consumers")).toHaveTextContent("3");
  expect(metric("Publish rate")).toHaveTextContent("0.4/s");
  expect(metric("Deliver rate")).toHaveTextContent("5.0/s");
  expect(screen.getByText("x-max-length").nextSibling).toHaveTextContent("100");
});

it("ratesKeepASparklineOfRecentValues", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T10:00:00Z"));
  let call = 0;
  server.use(
    http.get(`${base}/queues/invoices`, () => {
      const publishRate = ++call;
      return HttpResponse.json(
        rabbitFixtures.queueDetails("invoices", {
          summary: { ...rabbitFixtures.queueDetails("invoices").summary, publishRate },
        }),
      );
    }),
  );
  const { queryClient } = renderWithProviders(<Harness />);
  await screen.findByText("1.0/s");
  const polyline = () => screen.getByText("Publish rate").parentElement?.querySelector("polyline");
  expect(polyline()).toBeNull(); // one reading draws no line

  for (const { second, rate } of [
    { second: "05", rate: "2.0/s" },
    { second: "10", rate: "3.0/s" },
  ]) {
    vi.setSystemTime(new Date(`2026-12-15T10:00:${second}Z`));
    await queryClient.invalidateQueries({ queryKey: rabbitKeys.queue("invoices") });
    await screen.findByText(rate); // one reading at a time, as the 5 s poll gives them
  }

  await waitFor(() => expect(polyline()?.getAttribute("points")?.split(" ")).toHaveLength(3));
});

it("addsAndRemovesABinding", async () => {
  const posted: unknown[] = [];
  const removed: URLSearchParams[] = [];
  server.use(
    ...rabbitHandlers,
    http.post(`${base}/bindings`, async ({ request }) => {
      posted.push(await request.json());
      return HttpResponse.json(
        { exchange: "events", queue: "invoices", routingKey: "invoice.paid", propertiesKey: "invoice.paid" },
        { status: 201 },
      );
    }),
    http.delete(`${base}/bindings`, ({ request }) => {
      removed.push(new URL(request.url).searchParams);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  renderWithProviders(<Harness />);
  await screen.findByRole("heading", { name: "invoices" });
  openTab("Bindings");
  const row = within(await screen.findByRole("row", { name: /invoice\.#/ }));

  fireEvent.click(screen.getByRole("button", { name: "Add binding" }));
  const dialog = within(await screen.findByRole("dialog"));
  const exchanges = await dialog.findByRole("option", { name: "events" });
  expect(exchanges).toBeInTheDocument();
  expect(dialog.queryByRole("option", { name: /default exchange|amq\.default/ })).toBeNull();
  fireEvent.change(dialog.getByLabelText("Exchange"), { target: { value: "events" } });
  fireEvent.change(dialog.getByLabelText("Routing key"), { target: { value: "invoice.paid" } });
  fireEvent.click(dialog.getByRole("button", { name: "Add" }));

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(posted).toEqual([{ exchange: "events", queue: "invoices", routingKey: "invoice.paid" }]);

  fireEvent.click(
    row.getByRole("button", { name: "Remove binding from events to invoices with key invoice.#" }),
  );
  await waitFor(() => expect(removed).toHaveLength(1));
  expect(Object.fromEntries(removed[0] ?? [])).toEqual({
    exchange: "events",
    queue: "invoices",
    propertiesKey: "invoice.#",
  });
});

it("purgeExplainsWhatStays", async () => {
  let purged = 0;
  let reads = 0;
  server.use(
    http.get(`${base}/queues/invoices`, () => {
      reads++;
      return HttpResponse.json(rabbitFixtures.queueDetails("invoices"));
    }),
    http.delete(`${base}/queues/invoices/messages`, () => {
      purged++;
      return new HttpResponse(null, { status: 204 });
    }),
    ...rabbitHandlers,
  );
  renderWithProviders(<Harness />);
  await screen.findByRole("heading", { name: "invoices" });
  expect(reads).toBe(1);

  fireEvent.click(screen.getByRole("button", { name: "Purge" }));
  const dialog = within(await screen.findByRole("dialog"));
  expect(
    dialog.getByText("Removes the 12 ready messages. Unacknowledged messages stay."),
  ).toBeInTheDocument();
  expect(dialog.queryByRole("textbox")).toBeNull(); // a simple confirm, no typing
  fireEvent.click(dialog.getByRole("button", { name: "Purge queue" }));

  await waitFor(() => expect(purged).toBe(1));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(reads).toBe(2)); // the counts are read again at once, not at the next poll
});

it("deleteQueueNeedsItsName", async () => {
  let deleted = false;
  server.use(
    ...rabbitHandlers,
    http.delete(`${base}/queues/invoices`, () => {
      deleted = true;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const { queryClient, router } = renderWithProviders(<Harness />, "/services/rabbitmq/queues/invoices");
  queryClient.setQueryData(rabbitKeys.queues, rabbitFixtures.queues);
  await screen.findByRole("heading", { name: "invoices" });

  fireEvent.click(screen.getByRole("button", { name: "Delete queue" }));
  const dialog = within(await screen.findByRole("dialog"));
  const confirm = dialog.getByRole("button", { name: "Delete queue" });
  expect(confirm).toBeDisabled();
  fireEvent.change(dialog.getByLabelText("Type invoices to confirm"), { target: { value: "invoices" } });
  expect(confirm).toBeEnabled();
  fireEvent.click(confirm);

  await waitFor(() => expect(deleted).toBe(true));
  await waitFor(() => expect(router.state.location.pathname).toBe("/services/rabbitmq"));
  expect(queryClient.getQueryState(rabbitKeys.queues)?.isInvalidated).toBe(true);
});

it("createQueueSendsTypeAndDurability", async () => {
  const bodies: unknown[] = [];
  server.use(
    http.post(`${base}/queues`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(rabbitFixtures.queueDetails("pedidos ção"), { status: 201 });
    }),
  );
  const onOpenChange = vi.fn();
  renderWithProviders(<CreateQueueDialog open onOpenChange={onOpenChange} onCreated={() => {}} />);

  const dialog = within(await screen.findByRole("dialog"));
  expect(dialog.getByLabelText("Type")).toHaveValue("classic");
  expect(dialog.getByRole("checkbox", { name: "Durable" })).toBeChecked();
  fireEvent.change(dialog.getByLabelText("Name"), { target: { value: "pedidos ção" } });
  fireEvent.click(dialog.getByRole("checkbox", { name: "Durable" }));
  fireEvent.click(dialog.getByRole("button", { name: "Create" }));

  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  expect(bodies).toEqual([{ name: "pedidos ção", type: "classic", durable: false }]);
});

it("aQuorumQueueIsAlwaysDurable", async () => {
  const bodies: unknown[] = [];
  server.use(
    http.post(`${base}/queues`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(rabbitFixtures.queueDetails("q"), { status: 201 });
    }),
  );
  renderWithProviders(<CreateQueueDialog open onOpenChange={() => {}} onCreated={() => {}} />);
  const dialog = within(await screen.findByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Name"), { target: { value: "q" } });
  fireEvent.click(dialog.getByRole("checkbox", { name: "Durable" })); // off, then the type turns it on

  fireEvent.change(dialog.getByLabelText("Type"), { target: { value: "quorum" } });

  expect(dialog.getByRole("checkbox", { name: "Durable" })).toBeChecked();
  expect(dialog.getByRole("checkbox", { name: "Durable" })).toBeDisabled();
  fireEvent.click(dialog.getByRole("button", { name: "Create" }));
  await waitFor(() => expect(bodies).toEqual([{ name: "q", type: "quorum", durable: true }]));
});

it("createQueueClosingDropsTheDraft", async () => {
  renderWithProviders(<Opener />);
  let dialog = within(await screen.findByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Name"), { target: { value: "draft" } });
  fireEvent.click(dialog.getByRole("checkbox", { name: "Durable" }));
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  fireEvent.click(screen.getByRole("button", { name: "open" }));

  dialog = within(await screen.findByRole("dialog"));
  expect(dialog.getByLabelText("Name")).toHaveValue("");
  expect(dialog.getByRole("checkbox", { name: "Durable" })).toBeChecked();
});

it("publishFromAQueueGoesToTheDefaultExchangeWithItsName", async () => {
  const published: unknown[] = [];
  server.use(
    ...rabbitHandlers,
    http.post(`${base}/exchanges/amq.default/publish`, async ({ request }) => {
      published.push(await request.json());
      return HttpResponse.json({ routed: true });
    }),
  );
  renderWithProviders(<Harness />);
  await screen.findByRole("heading", { name: "invoices" });

  fireEvent.click(screen.getByRole("button", { name: "Publish" }));
  const dialog = within(await screen.findByRole("dialog"));
  expect(dialog.getByRole("heading", { name: "Publish to (default exchange)" })).toBeInTheDocument();
  expect(dialog.getByLabelText("Routing key")).toHaveValue("invoices");
  fireEvent.click(dialog.getByRole("button", { name: "Publish" }));

  await dialog.findByText("Routed to at least one queue");
  expect(published).toEqual([{ routingKey: "invoices", payload: "", headers: {}, properties: {} }]);
});

it("theMessagesTabIsOneOfTheQueueTabs", async () => {
  server.use(...rabbitHandlers);
  renderWithProviders(<Harness />);
  await screen.findByRole("heading", { name: "invoices" });

  openTab("Messages");

  expect(await screen.findByRole("button", { name: "Get messages" })).toBeInTheDocument();
});

it("purgeTextIsSingularForOneMessage", async () => {
  const one = rabbitFixtures.queueDetails("invoices");
  server.use(
    http.get(`${base}/queues/invoices`, () =>
      HttpResponse.json({ ...one, summary: { ...one.summary, ready: 1 } }),
    ),
    ...rabbitHandlers,
  );
  renderWithProviders(<Harness />);
  await screen.findByRole("heading", { name: "invoices" });
  fireEvent.click(screen.getByRole("button", { name: "Purge" }));
  const dialog = within(await screen.findByRole("dialog"));
  expect(dialog.getByText("Removes the 1 ready message. Unacknowledged messages stay.")).toBeInTheDocument();
});

it("anUnbindErrorGoesAwayWhenTheBindingLeavesTheList", async () => {
  let gone = false;
  server.use(
    http.get(`${base}/queues/invoices`, () =>
      HttpResponse.json(rabbitFixtures.queueDetails("invoices", gone ? { bindings: [] } : {})),
    ),
    http.delete(`${base}/bindings`, () => problemResponse(404, "not-found", "Binding not found")),
    ...rabbitHandlers,
  );
  const { queryClient } = renderWithProviders(<Harness />);
  await screen.findByRole("heading", { name: "invoices" });
  openTab("Bindings");
  fireEvent.click(
    await screen.findByRole("button", { name: "Remove binding from events to invoices with key invoice.#" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("Binding not found");

  gone = true; // someone else removed it
  await queryClient.invalidateQueries();
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
});

it("purgeTextSaysSoWhenNothingIsReady", async () => {
  const empty = rabbitFixtures.queueDetails("invoices");
  server.use(
    http.get(`${base}/queues/invoices`, () =>
      HttpResponse.json({ ...empty, summary: { ...empty.summary, ready: 0 } }),
    ),
    ...rabbitHandlers,
  );
  renderWithProviders(<Harness />);
  await screen.findByRole("heading", { name: "invoices" });
  fireEvent.click(screen.getByRole("button", { name: "Purge" }));
  const dialog = within(await screen.findByRole("dialog"));
  expect(dialog.getByText("There are no ready messages to remove.")).toBeInTheDocument();
});
