import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { beforeEach, expect, it } from "vitest";
import { platformIs, problemResponse } from "@/test/handlers";
import { server } from "@/test/server";
import { platform, service } from "@/testing/fixtures";
import { renderWithProviders } from "@/testing/render";
import { EXPORT_URL } from "./api";
import { wiremockHandlers } from "./mocks";
import { WireMockLayout } from "./WireMockLayout";

const wiremockIs = (status: "starting" | "failed" | "ready") =>
  platformIs(platform({ services: [service({ id: "wiremock", displayName: "WireMock", status })] }));

beforeEach(() => server.use(wiremockIs("ready")));

it("listsMocksByLabelWithStatus", async () => {
  server.use(...wiremockHandlers);
  renderWithProviders(<WireMockLayout />, "/services/wiremock");

  const named = await screen.findByRole("link", { name: /^List orders/ });
  expect(named).toHaveAttribute("href", "/services/wiremock/mocks/orders-list");
  expect(named).toHaveTextContent("200");
  const unnamed = screen.getByRole("link", { name: /^POST \/orders/ });
  expect(unnamed).toHaveTextContent("201");
  expect(screen.getByRole("heading", { name: /Mocks/ })).toHaveTextContent("(3)");
});

it("createMockNavigatesToTheNewMockPath", async () => {
  server.use(...wiremockHandlers);
  const { router } = renderWithProviders(<WireMockLayout />, "/services/wiremock");
  fireEvent.click(await screen.findByRole("button", { name: "Create mock" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/services/wiremock/mocks/new"));
});

it("exportLinksTheDownload", async () => {
  server.use(...wiremockHandlers);
  renderWithProviders(<WireMockLayout />, "/services/wiremock");
  const link = await screen.findByRole("link", { name: "Export" });
  expect(link).toHaveAttribute("href", EXPORT_URL);
  expect(link).toHaveAttribute("download");
  expect(screen.getByRole("link", { name: "Requests" })).toHaveAttribute("href", "/services/wiremock");
  expect(within(document.body).getAllByRole("link", { name: "Requests" })).toHaveLength(1);
});

it("showsTheNotReadyStateWithTheCause", async () => {
  server.use(
    wiremockIs("starting"),
    http.get("/api/v1/services/wiremock/*", () =>
      problemResponse(409, "service-not-ready", "WireMock is still starting"),
    ),
  );
  renderWithProviders(<WireMockLayout />, "/services/wiremock");

  expect(await screen.findByRole("alert")).toHaveTextContent("WireMock is still starting");
  expect(screen.getByText("This page opens by itself once WireMock is ready.")).toBeInTheDocument();
});
