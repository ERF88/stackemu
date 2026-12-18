import { EditorView } from "@codemirror/view";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { beforeEach, expect, it } from "vitest";
import { problemResponse } from "@/test/handlers";
import { server } from "@/test/server";
import { renderWithProviders } from "@/testing/render";
import type { Mapping } from "../api";
import { wiremockFixtures, wiremockHandlers } from "../mocks";
import { MockPage } from "./MockPage";

const base = "/api/v1/services/wiremock/mocks";
const rich: Mapping = {
  id: "rich",
  name: "Rich",
  priority: 2,
  request: {
    method: "POST",
    urlPath: "/orders",
    bodyPatterns: [{ matchesJsonPath: "$.id" }],
    queryParameters: { page: { equalTo: "1" } },
    headers: { Accept: { contains: "json" } },
  },
  response: { status: 200, body: "ok", fixedDelayMilliseconds: 250, transformers: ["response-template"] },
  scenarioName: "checkout",
};

const openTab = (tab: HTMLElement) => fireEvent.mouseDown(tab, { button: 0 });

beforeEach(() => server.use(...wiremockHandlers));

/** Replaces the whole document of the JSON editor, the way typing would. */
const setJson = (text: string) => {
  const view = EditorView.findFromDOM(screen.getByRole("textbox", { name: "Mock JSON" }));
  if (!view) throw new Error("no editor");
  act(() => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } }));
};

it("editsStatusThroughTheFormAndSaves", async () => {
  let saved: Mapping | undefined;
  server.use(
    http.get(`${base}/rich`, () => HttpResponse.json(rich)),
    http.put(`${base}/rich`, async ({ request }) => {
      saved = (await request.json()) as Mapping;
      return HttpResponse.json(saved);
    }),
  );
  renderWithProviders(<MockPage mock="rich" />);

  fireEvent.change(await screen.findByLabelText("Status"), { target: { value: "201" } });
  expect(screen.getByText(/also uses/)).toHaveTextContent("request.bodyPatterns");
  expect(screen.getByText(/also uses/)).toHaveTextContent("JSON tab");
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await waitFor(() => expect(saved).toBeDefined());
  const expected = structuredClone(rich);
  (expected.response as Mapping).status = 201;
  expect(JSON.stringify(saved)).toBe(JSON.stringify(expected));
  expect(await screen.findByText("Saved")).toBeInTheDocument();
});

it("jsonEditsShowInTheForm", async () => {
  renderWithProviders(<MockPage mock="orders-create" />);

  openTab(await screen.findByRole("tab", { name: "JSON" }));
  expect(await screen.findByRole("textbox", { name: "Mock JSON" })).toBeInTheDocument();
  setJson('{"request":{"method":"PUT","urlPath":"/changed"},"response":{"status":418}}');
  openTab(screen.getByRole("tab", { name: "Form" }));

  expect(await screen.findByLabelText("Status")).toHaveValue(418);
  expect(screen.getByLabelText("URL")).toHaveValue("/changed");
  expect(screen.getByLabelText("Method")).toHaveValue("PUT");
});

it("invalidJsonStaysOnTheJsonTab", async () => {
  renderWithProviders(<MockPage mock="orders-create" />);

  openTab(await screen.findByRole("tab", { name: "JSON" }));
  await screen.findByRole("textbox", { name: "Mock JSON" });
  setJson("{nope");
  openTab(screen.getByRole("tab", { name: "Form" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("The JSON is not valid");
  expect(screen.getByRole("tab", { name: "JSON" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
});

it("warnsThatFolderMocksAreReimported", async () => {
  renderWithProviders(<MockPage mock="orders-list" />);

  expect(await screen.findByText("From the project folder")).toBeInTheDocument();
  expect(screen.getByText(/mappings\/orders\.json/)).toHaveTextContent(
    "Edits last until StackEmu restarts; export to keep them",
  );
});

it("deletingDoesNotRefetchTheGoneMock", async () => {
  const reads: string[] = [];
  let deleted = false;
  server.use(
    http.get(`${base}/orders-create`, () => {
      reads.push(deleted ? "after" : "before");
      return deleted
        ? problemResponse(404, "not-found", "Mock orders-create does not exist")
        : HttpResponse.json(wiremockFixtures.mapping("orders-create"));
    }),
    http.delete(`${base}/orders-create`, () => {
      deleted = true;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const { router } = renderWithProviders(<MockPage mock="orders-create" />);

  fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete mock" }));

  await waitFor(() => expect(router.state.location.pathname).toBe("/services/wiremock"));
  expect(reads).not.toContain("after"); // no flash of "Mock not found" before leaving
});

it("theSavedNoticeGoesAwayOnTheNextEdit", async () => {
  renderWithProviders(<MockPage mock="orders-create" />);

  fireEvent.click(await screen.findByRole("button", { name: "Save" }));
  expect(await screen.findByText("Saved")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Status"), { target: { value: "202" } });

  await waitFor(() => expect(screen.queryByText("Saved")).not.toBeInTheDocument()); // query observers notify in a later tick
});

it("deleteConfirmsAndLeaves", async () => {
  let deleted = false;
  server.use(
    http.delete(`${base}/orders-create`, () => {
      deleted = true;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const { router } = renderWithProviders(<MockPage mock="orders-create" />);

  fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
  expect(deleted).toBe(false);
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete mock" }));

  await waitFor(() => expect(deleted).toBe(true));
  await waitFor(() => expect(router.state.location.pathname).toBe("/services/wiremock"));
});

it("showsTheAdminErrorDetail", async () => {
  server.use(
    http.put(`${base}/orders-create`, () =>
      problemResponse(400, "invalid-request", "Error parsing JSON at /request/foo: unknown property"),
    ),
  );
  renderWithProviders(<MockPage mock="orders-create" />);

  fireEvent.click(await screen.findByRole("button", { name: "Save" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("at /request/foo: unknown property");
});

it("aGoneMockIsNotFound", async () => {
  server.use(http.get(`${base}/gone`, () => problemResponse(404, "not-found", "Mock gone does not exist")));
  renderWithProviders(<MockPage mock="gone" />);

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Mock not found");
  expect(alert).toHaveTextContent("Mock gone does not exist");
});
