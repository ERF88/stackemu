import { screen, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { beforeEach, expect, it } from "vitest";
import { problemResponse } from "@/test/handlers";
import { server } from "@/test/server";
import { renderWithProviders } from "@/testing/render";
import { wiremockFixtures, wiremockHandlers } from "../mocks";
import { RequestPage } from "./RequestPage";

it("tonesTheStatusByItsClassNotByTheMatch", async () => {
  server.use(...wiremockHandlers);
  const details = wiremockFixtures.requestDetails("req-matched");
  server.use(
    http.get("/api/v1/services/wiremock/requests/req-matched", () =>
      HttpResponse.json({ ...details, summary: { ...details.summary, status: 500 } }),
    ),
  );
  renderWithProviders(<RequestPage request="req-matched" />);

  expect(await screen.findByText("500")).toHaveClass("text-danger"); // a mock answering 500 is not a success
});

beforeEach(() => server.use(...wiremockHandlers));

it("showsBothSidesWithFormattedJson", async () => {
  renderWithProviders(<RequestPage request="req-matched" />);

  expect(await screen.findByRole("heading", { name: /GET \/orders\?page=1/ })).toBeInTheDocument();
  expect(screen.getByText("200")).toBeInTheDocument();
  const request = within(screen.getByRole("region", { name: "Request" }));
  expect(request.getByText("Host")).toBeInTheDocument();
  expect(request.getByText("localhost:8089")).toBeInTheDocument();
  expect(request.getByText(/"amount": 10/)).toBeInTheDocument(); // formatted, not '{"amount":10}'
  const response = within(screen.getByRole("region", { name: "Response" }));
  expect(response.getByText("Content-Type")).toBeInTheDocument();
  expect(response.getByText(/"ok": true/)).toBeInTheDocument();
});

it("linksTheMockThatMatched", async () => {
  renderWithProviders(<RequestPage request="req-matched" />);

  const link = await screen.findByRole("link", { name: "List orders" });
  expect(link).toHaveAttribute("href", "/services/wiremock/mocks/orders-list");
  expect(screen.getByText(/Matched by/)).toBeInTheDocument();
});

it("linksAMockThatNoLongerExistsByItsId", async () => {
  server.use(http.get("/api/v1/services/wiremock/mocks", () => HttpResponse.json([])));
  renderWithProviders(<RequestPage request="req-matched" />);

  const link = await screen.findByRole("link", { name: /orders-list/ });
  expect(link).toHaveAttribute("href", "/services/wiremock/mocks/orders-list");
});

it("offersToCreateAMockWhenNothingMatched", async () => {
  renderWithProviders(<RequestPage request="req-unmatched" />);

  expect(await screen.findByText("No mock matched")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Create mock from this request" })).toHaveAttribute(
    "href",
    "/services/wiremock/mocks/new?from=req-unmatched",
  );
});

it("marksBinaryBodies", async () => {
  renderWithProviders(<RequestPage request="req-binary" />);

  const request = within(await screen.findByRole("region", { name: "Request" }));
  expect(request.getByText("binary, 16 bytes")).toBeInTheDocument();
  expect(request.queryByText(/iVBOR/)).toBeNull();
});

it("aGoneRequestIsNotFound", async () => {
  server.use(
    http.get("/api/v1/services/wiremock/requests/:id", () =>
      problemResponse(404, "not-found", "Request gone is no longer in the journal"),
    ),
  );
  renderWithProviders(<RequestPage request="gone" />);

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Request not found");
  expect(alert).toHaveTextContent("Request gone is no longer in the journal");
});
