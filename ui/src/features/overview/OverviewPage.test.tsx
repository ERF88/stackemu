import { fireEvent, screen, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";
import { platformIs, reloadAccepts } from "@/test/handlers";
import { server } from "@/test/server";
import { platform, service } from "@/testing/fixtures";
import { renderWithProviders } from "@/testing/render";
import { OverviewPage } from "./OverviewPage";

const loaded = { state: "loaded" as const, project: "shop", persistence: true, errors: [] };

describe("OverviewPage", () => {
  it("showsDockerFix", async () => {
    server.use(platformIs(platform({ runtime: { available: false, detail: "permission denied" } })));
    renderWithProviders(<OverviewPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Docker is unavailable");
    expect(screen.getByText(/-v \/var\/run\/docker.sock:\/var\/run\/docker.sock/)).toBeInTheDocument();
  });

  it("showsExampleWhenConfigMissing", async () => {
    server.use(platformIs(platform({ config: { state: "missing", errors: [] }, services: [] })));
    renderWithProviders(<OverviewPage />);

    expect(await screen.findByText("No stackemu.yaml found")).toBeInTheDocument();
    expect(screen.getByText(/version: 1/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reload configuration" })).toBeInTheDocument();
  });

  it("listsConfigErrors", async () => {
    const errors = [{ path: "services.nope", message: "unknown service", line: 3 }];
    server.use(platformIs(platform({ config: { state: "invalid", errors }, services: [] })));
    renderWithProviders(<OverviewPage />);

    expect(await screen.findByText("services.nope")).toBeInTheDocument();
    expect(screen.getByText(/line 3/)).toBeInTheDocument();
  });

  it("showsNoServicesState", async () => {
    server.use(platformIs(platform({ config: loaded, services: [] })));
    renderWithProviders(<OverviewPage />);

    expect(await screen.findByText("No services enabled")).toBeInTheDocument();
  });

  it("showsReadyCount", async () => {
    const services = [service(), service({ id: "kafka", displayName: "Kafka", status: "starting" })];
    server.use(platformIs(platform({ config: loaded, services })));
    renderWithProviders(<OverviewPage />);

    expect(await screen.findByText("1 of 2 services ready")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "shop" })).toBeInTheDocument();
  });

  it("reloadPostsJson", async () => {
    let contentType: string | null = null;
    server.use(
      platformIs(platform()),
      reloadAccepts(platform(), (request) => {
        contentType = request.headers.get("content-type");
      }),
    );
    renderWithProviders(<OverviewPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Reload configuration" }));

    await waitFor(() => expect(contentType).toMatch(/^application\/json/));
  });

  it("reloadRefetchesInsteadOfWritingItsResponseOverNewerState", async () => {
    const stale = platform({ config: loaded, services: [service({ status: "starting" })] });
    const newer = platform({ config: loaded, services: [service({ status: "ready" })] });
    let reads = 0;
    server.use(
      http.get("/api/v1/platform", () => HttpResponse.json(++reads === 1 ? stale : newer)),
      reloadAccepts(stale),
    );
    renderWithProviders(<OverviewPage />);
    expect(await screen.findByText("0 of 1 services ready")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reload configuration" }));

    expect(await screen.findByText("1 of 1 services ready")).toBeInTheDocument();
    expect(reads).toBe(2);
  });
});
