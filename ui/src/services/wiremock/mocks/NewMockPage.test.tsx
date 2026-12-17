import { fireEvent, screen, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { beforeEach, expect, it } from "vitest";
import { server } from "@/test/server";
import { renderWithProviders } from "@/testing/render";
import type { Mapping } from "../api";
import { wiremockHandlers } from "../mocks";
import { NewMockPage } from "./NewMockPage";

beforeEach(() => server.use(...wiremockHandlers));

it("prefillsFromTheRequest", async () => {
  renderWithProviders(<NewMockPage from="req-unmatched" />);

  expect(await screen.findByLabelText("URL")).toHaveValue("/payments");
  expect(screen.getByLabelText("Method")).toHaveValue("POST");
  expect(screen.getByLabelText("URL type")).toHaveValue("url");
  expect(screen.getByLabelText("Status")).toHaveValue(200);
});

it("startsFromABlankMockWithoutARequest", async () => {
  renderWithProviders(<NewMockPage />);

  expect(await screen.findByLabelText("URL")).toHaveValue("/");
  expect(screen.getByLabelText("Method")).toHaveValue("GET");
});

it("createsAndOpensTheNewMock", async () => {
  let created: Mapping | undefined;
  server.use(
    http.post("/api/v1/services/wiremock/mocks", async ({ request }) => {
      created = (await request.json()) as Mapping;
      return HttpResponse.json({ id: "new id", ...created }, { status: 201 });
    }),
  );
  const { router } = renderWithProviders(<NewMockPage from="req-unmatched" />);

  fireEvent.change(await screen.findByLabelText("Status"), { target: { value: "202" } });
  fireEvent.click(screen.getByRole("button", { name: "Create" }));

  await waitFor(() => expect(router.state.location.pathname).toBe("/services/wiremock/mocks/new id"));
  expect(created).toEqual({
    request: { method: "POST", url: "/payments" },
    response: { status: 202 },
  });
});
