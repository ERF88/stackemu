import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FakeEventSource } from "@/test/event-source";
import { platformIs } from "@/test/handlers";
import { fakeLayout } from "@/test/layout";
import { server } from "@/test/server";
import { platform, service } from "@/testing/fixtures";
import { renderWithProviders } from "@/testing/render";
import { wiremockFixtures, wiremockHandlers } from "../mocks";
import { JournalPage } from "./JournalPage";

const [matched, unmatched] = wiremockFixtures.requests;
const emit = (...requests: unknown[]) => act(() => FakeEventSource.latest().emit("requests", { requests }));

/** Renders the page and waits for the router to mount it, which opens the stream. */
const open = async () => {
  renderWithProviders(<JournalPage />);
  await screen.findByRole("heading", { name: "Requests" });
};

beforeEach(() => {
  fakeLayout();
  server.use(
    ...wiremockHandlers,
    platformIs(
      platform({
        services: [
          service({
            id: "wiremock",
            displayName: "WireMock",
            connections: [{ key: "wiremock.url", label: "Base URL", value: "http://localhost:8089" }],
          }),
        ],
      }),
    ),
  );
});
afterEach(() => vi.restoreAllMocks());

it("highlightsUnmatchedRequests", async () => {
  await open();
  emit(matched, unmatched);

  const row = screen.getByRole("row", { name: /\/payments/ });
  expect(within(row).getByRole("img", { name: "Request without a matching mock" })).toBeInTheDocument();
  expect(within(row).getByText("No match")).toBeInTheDocument();
  const ok = screen.getByRole("row", { name: /\/orders/ });
  expect(within(ok).queryByRole("img")).toBeNull();
  expect(within(ok).getByText("Matched")).toBeInTheDocument();
  expect(within(ok).getByRole("link", { name: "/orders?page=1" })).toHaveAttribute(
    "href",
    "/services/wiremock/requests/req-matched",
  );
});

it("countsUnmatched", async () => {
  await open();
  emit(...wiremockFixtures.requests);

  expect(screen.getByText("2 without a match")).toBeInTheDocument();
});

it("filtersToUnmatched", async () => {
  await open();
  emit(...wiremockFixtures.requests);

  fireEvent.click(screen.getByRole("switch", { name: "Only unmatched" }));

  expect(screen.queryByRole("row", { name: /\/orders/ })).toBeNull();
  expect(screen.getByRole("row", { name: /\/payments/ })).toBeInTheDocument();
  expect(screen.getByRole("row", { name: /\/upload/ })).toBeInTheDocument();
});

it("clearsAfterConfirming", async () => {
  let cleared = false;
  server.use(
    http.delete("/api/v1/services/wiremock/requests", () => {
      cleared = true;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  await open();
  emit(matched);

  fireEvent.click(screen.getByRole("button", { name: "Clear journal" }));
  expect(cleared).toBe(false);
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Clear journal" }));

  await waitFor(() => expect(cleared).toBe(true));
  await waitFor(() => expect(FakeEventSource.instances).toHaveLength(2));
  expect(screen.queryByRole("row", { name: /\/orders/ })).toBeNull();
});

it("unmatchedRowsOfferToCreateAMock", async () => {
  await open();
  emit(matched, unmatched);

  const link = within(screen.getByRole("row", { name: /\/payments/ })).getByRole("link", {
    name: "Create mock",
  });
  expect(link).toHaveAttribute("href", "/services/wiremock/mocks/new?from=req-unmatched");
  expect(
    within(screen.getByRole("row", { name: /\/orders/ })).queryByRole("link", { name: "Create mock" }),
  ).toBeNull();
});

it("tellsWhereToPointTheApplicationWhenEmpty", async () => {
  await open();

  expect(await screen.findByText(/Point your application at http:\/\/localhost:8089/)).toBeInTheDocument();
});

it("showsWhyTheStreamStoppedAndReconnects", async () => {
  await open();
  act(() => FakeEventSource.latest().emitRaw("failed", "oops"));

  expect(screen.getByRole("alert")).toHaveTextContent("The connection to the stream was lost.");
  fireEvent.click(screen.getByRole("button", { name: "Reconnect" }));
  expect(FakeEventSource.instances).toHaveLength(2);
});
