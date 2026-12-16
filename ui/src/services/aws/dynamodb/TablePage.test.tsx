import { EditorView } from "@codemirror/view";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { expect, it } from "vitest";
import { problemResponse } from "@/test/handlers";
import { server } from "@/test/server";
import { renderWithProviders } from "@/testing/render";
import type { Table } from "../api";
import { CreateTableDialog } from "./CreateTableDialog";
import { TablePage } from "./TablePage";

const base = "/api/v1/services/aws/dynamodb/tables";
const table: Table = {
  name: "orders",
  status: "ACTIVE",
  itemCount: 3,
  partitionKey: { name: "id", type: "S" },
  sortKey: { name: "version", type: "N" },
};
const json = (text: string) => new HttpResponse(text, { headers: { "Content-Type": "application/json" } });
const first = '{"id":"a","version":1,"total":12345678901234567890.123}';
const second = '{"id":"b","version":2}';

const serve = (...pages: string[]) => {
  const cursors: (string | null)[] = [];
  server.use(
    http.get(base, () => HttpResponse.json([table])),
    http.get(`${base}/orders/items`, ({ request }) => {
      const cursor = new URL(request.url).searchParams.get("cursor");
      cursors.push(cursor);
      return json(pages[cursor ? 1 : 0] as string);
    }),
  );
  return cursors;
};

/** Replaces the editor's whole document, the way typing would. */
const setEditor = (dialog: HTMLElement, text: string) => {
  const view = EditorView.findFromDOM(within(dialog).getByRole("textbox", { name: "Item" }));
  if (!view) throw new Error("no editor");
  act(() => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } }));
};

it("pagesWithLoadMore", async () => {
  const cursors = serve(`{"items":[${first},${second}],"cursor":"c1"}`, '{"items":[]}');
  renderWithProviders(<TablePage table="orders" />);

  expect(await screen.findByText(/12345678901234567890\.123/)).toBeInTheDocument();
  expect(screen.getByText(/Partition key id \(S\)/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Load more" }));

  await waitFor(() => expect(cursors).toEqual([null, "c1"]));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument());
  expect(screen.getAllByRole("button", { name: /^Edit item/ })).toHaveLength(2);
});

it("savesEditedItem", async () => {
  serve(`{"items":[${first}]}`);
  const bodies: string[] = [];
  server.use(
    http.put(`${base}/orders/items`, async ({ request }) => {
      bodies.push(await request.text());
      return new HttpResponse(null, { status: 204 });
    }),
  );
  renderWithProviders(<TablePage table="orders" />);
  fireEvent.click(await screen.findByRole("button", { name: /^Edit item/ }));
  const dialog = await screen.findByRole("dialog");

  const edited = '{"id":"a","version":1,"total":99999999999999999999.999}';
  setEditor(dialog, edited);
  fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

  await waitFor(() => expect(bodies).toEqual([edited]));
});

it("warnsWhenKeyChanges", async () => {
  serve(`{"items":[${first}]}`);
  renderWithProviders(<TablePage table="orders" />);
  fireEvent.click(await screen.findByRole("button", { name: /^Edit item/ }));
  const dialog = await screen.findByRole("dialog");
  const warning = "Saving with a new key creates another item; the original stays";

  expect(within(dialog).queryByText(warning)).not.toBeInTheDocument();
  setEditor(dialog, `  ${first.replace("12345678901234567890.123", "1")}\n`);
  expect(within(dialog).queryByText(warning)).not.toBeInTheDocument();
  setEditor(dialog, '{"id":"z","version":1}');
  expect(await within(dialog).findByText(warning)).toBeInTheDocument();
});

it("doesNotWarnOnOpeningAnItemWithABinaryKey", async () => {
  const binaryTable = { ...table, partitionKey: { name: "id", type: "B" }, sortKey: undefined };
  server.use(
    http.get(base, () => HttpResponse.json([binaryTable])),
    http.get(`${base}/orders/items`, () => json('{"items":[{"id":{"$binary":"AAE="},"n":1}]}')),
  );
  renderWithProviders(<TablePage table="orders" />);
  fireEvent.click(await screen.findByRole("button", { name: /^Edit item/ }));
  const dialog = await screen.findByRole("dialog");

  expect(within(dialog).queryByText(/creates another item/)).not.toBeInTheDocument();
});

it("deletesWithTheExactKey", async () => {
  serve('{"items":[{"id":"a","version":12345678901234567890.123}]}');
  const keys: (string | null)[] = [];
  server.use(
    http.delete(`${base}/orders/items`, ({ request }) => {
      keys.push(new URL(request.url).searchParams.get("key"));
      return new HttpResponse(null, { status: 204 });
    }),
  );
  renderWithProviders(<TablePage table="orders" />);
  fireEvent.click(await screen.findByRole("button", { name: /^Delete item/ }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete item" }));

  await waitFor(() => expect(keys).toEqual(['{"id":"a","version":12345678901234567890.123}']));
});

it("showsValidationErrorFromServer", async () => {
  serve(`{"items":[${first}]}`);
  server.use(
    http.put(`${base}/orders/items`, () =>
      problemResponse(400, "invalid-request", "version must be a number (N)"),
    ),
  );
  renderWithProviders(<TablePage table="orders" />);
  fireEvent.click(await screen.findByRole("button", { name: /^Edit item/ }));
  const dialog = await screen.findByRole("dialog");

  fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

  expect(await within(dialog).findByRole("alert")).toHaveTextContent("version must be a number (N)");
  expect(screen.getByRole("dialog")).toBeInTheDocument();
});

it("createsTableWithSortKey", async () => {
  const bodies: unknown[] = [];
  server.use(
    http.post(base, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(table, { status: 201 });
    }),
  );
  renderWithProviders(<CreateTableDialog open onOpenChange={() => {}} onCreated={() => {}} />);
  const dialog = await screen.findByRole("dialog");

  fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "orders" } });
  fireEvent.change(within(dialog).getByLabelText("Partition key"), { target: { value: "id" } });
  fireEvent.change(within(dialog).getByLabelText("Sort key"), { target: { value: "version" } });
  fireEvent.change(within(dialog).getByLabelText("Sort key type"), { target: { value: "N" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));

  await waitFor(() =>
    expect(bodies).toEqual([
      {
        name: "orders",
        partitionKey: { name: "id", type: "S" },
        sortKey: { name: "version", type: "N" },
      },
    ]),
  );
});

it("showsChangedNumbersAfterARefetch", async () => {
  let n = 1;
  server.use(
    http.get(base, () => HttpResponse.json([table])),
    http.get(`${base}/orders/items`, () => json(`{"items":[{"id":"a","version":1,"n":${n}}]}`)),
    http.put(`${base}/orders/items`, () => {
      n = 2;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  renderWithProviders(<TablePage table="orders" />);
  expect(await screen.findByText('{"n":1}')).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /^Edit item/ }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Save" }));

  expect(await screen.findByText('{"n":2}')).toBeInTheDocument();
  expect(document.body).not.toHaveTextContent("rawJSON");
});

it("namesEachRowActionAfterItsItem", async () => {
  serve(`{"items":[${first},${second}]}`);
  renderWithProviders(<TablePage table="orders" />);

  expect(await screen.findByRole("button", { name: "Edit item a / 1" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Edit item b / 2" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Delete item b / 2" })).toBeInTheDocument();
});
