import { useQuery } from "@tanstack/react-query";
import { act, screen } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { beforeEach, expect, it } from "vitest";
import { FakeEventSource } from "@/test/event-source";
import { platformIs } from "@/test/handlers";
import { server } from "@/test/server";
import { platform, service } from "@/testing/fixtures";
import { renderWithProviders } from "@/testing/render";
import { ServiceLayout } from "./ServiceLayout";

const problem = (status: number, kind: string, detail: string) =>
  HttpResponse.json(
    { type: `urn:stackemu:problem:${kind}`, title: kind, status, detail },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );
const listOf = (path: string, names: string[]) =>
  http.get(`/api/v1/services/demo/${path}`, () => HttpResponse.json(names));
const notReady = (detail: string) =>
  http.get("/api/v1/services/demo/*", () => problem(409, "service-not-ready", detail));
const demoIs = (status: "starting" | "failed" | "ready") =>
  platformIs(platform({ services: [service({ id: "demo", displayName: "Demo", status })] }));

const useList = (path: string) =>
  useQuery({
    queryKey: ["demo", path],
    queryFn: async () => {
      const response = await fetch(`/api/v1/services/demo/${path}`);
      if (!response.ok) throw await response.json();
      return (await response.json()) as string[];
    },
    retry: false,
  });

function Demo() {
  const things = useList("things");
  const stuff = useList("stuff");
  return (
    <ServiceLayout
      serviceId="demo"
      serviceName="Demo"
      filterLabel="Filter demo"
      groups={[
        { id: "things", label: "Things", query: things, names: things.data, base: "/services/demo/things" },
        { id: "stuff", label: "Stuff", query: stuff, names: stuff.data, base: "/services/demo/stuff" },
      ]}
    >
      <p>dialogs</p>
    </ServiceLayout>
  );
}

beforeEach(() => server.use(demoIs("ready")));

it("lists every group beside the page", async () => {
  server.use(listOf("things", ["alpha"]), listOf("stuff", ["beta"]));
  renderWithProviders(<Demo />, "/services/demo");

  expect(await screen.findByRole("link", { name: "alpha" })).toHaveAttribute(
    "href",
    "/services/demo/things/alpha",
  );
  expect(screen.getByRole("link", { name: "beta" })).toHaveAttribute("href", "/services/demo/stuff/beta");
  expect(screen.getByText("dialogs")).toBeInTheDocument();
});

it("shows the not-ready state with the service name", async () => {
  server.use(demoIs("starting"), notReady("Demo is still starting"));
  renderWithProviders(<Demo />, "/services/demo");

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Demo is still starting");
  expect(alert).toHaveTextContent("This page opens by itself once Demo is ready.");
  expect(screen.getByRole("link", { name: "Back to the overview" })).toHaveAttribute("href", "/");
});

it("opens by itself once the service turns ready", async () => {
  server.use(demoIs("starting"), notReady("Demo is starting"));
  renderWithProviders(<Demo />, "/services/demo");
  expect(await screen.findByRole("alert")).toHaveTextContent("Demo is starting");

  server.use(listOf("things", ["alpha"]), listOf("stuff", []));
  act(() =>
    FakeEventSource.latest().emit(
      "service-state",
      service({ id: "demo", displayName: "Demo", status: "ready" }),
    ),
  );

  expect(await screen.findByRole("link", { name: "alpha" })).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("tells how to declare the service when stackemu.yaml has no section for it", async () => {
  server.use(platformIs(platform({ services: [] })), notReady("Demo is not declared in stackemu.yaml"));
  renderWithProviders(<Demo />, "/services/demo");

  expect(await screen.findByText(/Add a section for demo to stackemu.yaml/)).toBeInTheDocument();
});

it("points to the overview when the service failed", async () => {
  server.use(demoIs("failed"), notReady("Demo failed"));
  renderWithProviders(<Demo />, "/services/demo");

  expect(await screen.findByText(/See the overview for what went wrong/)).toBeInTheDocument();
});

it("keeps the other groups when one list fails", async () => {
  server.use(
    http.get("/api/v1/services/demo/things", () => problem(502, "service-error", "Things broke")),
    listOf("stuff", ["beta"]),
  );
  renderWithProviders(<Demo />, "/services/demo");

  expect(await screen.findByRole("alert")).toHaveTextContent("Things: Things broke");
  expect(screen.getByRole("link", { name: "beta" })).toBeInTheDocument();
});

it("encodes each name as one path segment", async () => {
  server.use(listOf("things", ["a/b%c", "orders.v1"]), listOf("stuff", []));
  renderWithProviders(<Demo />, "/services/demo");

  expect(await screen.findByRole("link", { name: "a/b%c" })).toHaveAttribute(
    "href",
    "/services/demo/things/a%2Fb%25c",
  );
  expect(screen.getByRole("link", { name: "orders.v1" })).toHaveAttribute(
    "href",
    "/services/demo/things/orders.v1",
  );
});
