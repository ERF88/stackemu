import { EditorView } from "@codemirror/view";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { expect, it } from "vitest";
import { server } from "@/test/server";
import { renderWithProviders } from "@/testing/render";
import { PublishDialog } from "./PublishDialog";

/** Types into a CodeMirror editor, which jsdom cannot do through key events. */
const setEditor = (label: string, text: string) => {
  const view = EditorView.findFromDOM(screen.getByLabelText(label)) as EditorView;
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
};
const publishing = (routed: boolean) => {
  const bodies: unknown[] = [];
  server.use(
    http.post("/api/v1/services/rabbitmq/exchanges/events/publish", async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({ routed });
    }),
  );
  return bodies;
};

it("publishesWithHeadersAndProperties", async () => {
  const bodies = publishing(true);
  renderWithProviders(
    <PublishDialog exchange="events" routingKey="invoice.paid" open onOpenChange={() => {}} />,
  );
  const dialog = within(await screen.findByRole("dialog"));
  expect(dialog.getByLabelText("Routing key")).toHaveValue("invoice.paid");
  expect(dialog.getByText("Properties").closest("details")).not.toHaveAttribute("open");

  setEditor("Payload", '{"id":1}');
  fireEvent.click(dialog.getByRole("button", { name: "Add header" }));
  fireEvent.change(dialog.getByLabelText("Header 1 key"), { target: { value: "trace" } });
  fireEvent.change(dialog.getByLabelText("Header 1 value"), { target: { value: "abc" } });
  fireEvent.click(dialog.getByRole("button", { name: "Add header" })); // left blank, so skipped
  fireEvent.change(dialog.getByLabelText("Content type"), { target: { value: "application/json" } });
  fireEvent.click(dialog.getByRole("checkbox", { name: "Persistent" }));
  fireEvent.change(dialog.getByLabelText("Priority (0-255)"), { target: { value: "5" } });
  fireEvent.change(dialog.getByLabelText("Expiration (ms)"), { target: { value: "60000" } });
  fireEvent.click(dialog.getByRole("button", { name: "Publish" }));

  expect(await dialog.findByText("Routed to at least one queue")).toBeInTheDocument();
  expect(bodies).toEqual([
    {
      routingKey: "invoice.paid",
      payload: '{"id":1}',
      headers: { trace: "abc" },
      properties: { contentType: "application/json", persistent: true, priority: 5, expiration: "60000" },
    },
  ]);
  expect(dialog.getByLabelText("Routing key")).toHaveValue("invoice.paid"); // the form stays for the next one
});

it("warnsWhenNoQueueReceivedTheMessage", async () => {
  publishing(false);
  renderWithProviders(<PublishDialog exchange="events" open onOpenChange={() => {}} />);
  const dialog = within(await screen.findByRole("dialog"));

  fireEvent.change(dialog.getByLabelText("Routing key"), { target: { value: "nobody" } });
  fireEvent.click(dialog.getByRole("button", { name: "Publish" }));

  expect(
    await dialog.findByText("No queue received this message: check the routing key and bindings"),
  ).toBeInTheDocument();
  expect(dialog.queryByText("Routed to at least one queue")).toBeNull();
  // an edit makes the answer stale
  fireEvent.change(dialog.getByLabelText("Routing key"), { target: { value: "somebody" } });
  await waitFor(() => expect(dialog.queryByText(/No queue received this message/)).toBeNull());
});

it("aMessageWithNothingSetSendsOnlyItsRoutingKeyAndEmptyParts", async () => {
  const bodies = publishing(true);
  renderWithProviders(<PublishDialog exchange="events" open onOpenChange={() => {}} />);
  const dialog = within(await screen.findByRole("dialog"));

  fireEvent.click(dialog.getByRole("button", { name: "Publish" }));

  await dialog.findByText("Routed to at least one queue");
  expect(bodies).toEqual([{ routingKey: "", payload: "", headers: {}, properties: {} }]);
});

const openPublish = async () => {
  renderWithProviders(<PublishDialog exchange="events" routingKey="k" open onOpenChange={() => {}} />);
  return within(await screen.findByRole("dialog"));
};

it("repeatedHeaderKeysBlockSending", async () => {
  const dialog = await openPublish();
  fireEvent.click(dialog.getByRole("button", { name: "Add header" }));
  fireEvent.click(dialog.getByRole("button", { name: "Add header" }));
  fireEvent.change(dialog.getByLabelText("Header 1 key"), { target: { value: "a" } });
  fireEvent.change(dialog.getByLabelText("Header 2 key"), { target: { value: " a " } });

  expect(dialog.getByLabelText("Header 1 key")).toHaveAttribute("aria-invalid", "true");
  expect(dialog.getByLabelText("Header 2 key")).toHaveAttribute("aria-invalid", "true");
  expect(dialog.getByText("Two headers have the same key.")).toBeInTheDocument();
  expect(dialog.getByRole("button", { name: "Publish" })).toBeDisabled();
});

it("headerKeysAreTrimmedWhenSent", async () => {
  const bodies = publishing(true);
  const dialog = await openPublish();
  fireEvent.click(dialog.getByRole("button", { name: "Add header" }));
  fireEvent.change(dialog.getByLabelText("Header 1 key"), { target: { value: " x-id " } });
  fireEvent.change(dialog.getByLabelText("Header 1 value"), { target: { value: "1" } });
  fireEvent.click(dialog.getByRole("button", { name: "Publish" }));

  await waitFor(() => expect(bodies).toHaveLength(1));
  expect(bodies[0]).toMatchObject({ headers: { "x-id": "1" } });
});

it("aNegativeExpirationBlocksSending", async () => {
  const dialog = await openPublish();
  fireEvent.change(dialog.getByLabelText("Expiration (ms)"), { target: { value: "-1" } });

  expect(dialog.getByLabelText("Expiration (ms)")).toHaveAttribute("aria-invalid", "true");
  expect(dialog.getByRole("button", { name: "Publish" })).toBeDisabled();
});
