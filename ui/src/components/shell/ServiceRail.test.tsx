import { screen } from "@testing-library/react";
import { Box, House } from "lucide-react";
import { expect, it } from "vitest";
import { platformIs } from "@/test/handlers";
import { server } from "@/test/server";
import { platform, service } from "@/testing/fixtures";
import { renderWithProviders } from "@/testing/render";
import { PlatformServiceRail, ServiceRail } from "./ServiceRail";

const items = [
  { id: "home", label: "Overview", href: "/", icon: House },
  {
    id: "fake",
    label: "Fake",
    href: "/services/fake",
    icon: Box,
    color: "#0ea5e9",
    status: "ready" as const,
  },
];

it("marks the current page and names every item", async () => {
  renderWithProviders(<ServiceRail items={items} current="fake" />, "/services/fake");

  expect(await screen.findByRole("link", { name: /Fake/ })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: "Overview" })).not.toHaveAttribute("aria-current");
  for (const link of screen.getAllByRole("link")) expect(link).toHaveAccessibleName();
});

it("shows a link for each running service that has a console", async () => {
  server.use(
    platformIs(
      platform({
        services: [service({ id: "aws", displayName: "AWS", status: "ready" }), service({ id: "ghost" })],
      }),
    ),
  );
  renderWithProviders(<PlatformServiceRail />, "/");

  const link = await screen.findByRole("link", { name: "AWS, Ready" });
  expect(link).toHaveAttribute("href", "/services/aws");
  expect(screen.getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(["/", "/services/aws"]);
});

it("showsKafkaWhenItRuns", async () => {
  server.use(
    platformIs(platform({ services: [service({ id: "kafka", displayName: "Kafka", status: "ready" })] })),
  );
  renderWithProviders(<PlatformServiceRail />, "/");

  expect(await screen.findByRole("link", { name: "Kafka, Ready" })).toHaveAttribute(
    "href",
    "/services/kafka",
  );
});

it("showsRabbitMqWhenItRuns", async () => {
  server.use(
    platformIs(
      platform({ services: [service({ id: "rabbitmq", displayName: "RabbitMQ", status: "ready" })] }),
    ),
  );
  renderWithProviders(<PlatformServiceRail />, "/");

  expect(await screen.findByRole("link", { name: "RabbitMQ, Ready" })).toHaveAttribute(
    "href",
    "/services/rabbitmq",
  );
});

it("showsWireMockWhenItRuns", async () => {
  server.use(
    platformIs(
      platform({ services: [service({ id: "wiremock", displayName: "WireMock", status: "ready" })] }),
    ),
  );
  renderWithProviders(<PlatformServiceRail />, "/");

  expect(await screen.findByRole("link", { name: "WireMock, Ready" })).toHaveAttribute(
    "href",
    "/services/wiremock",
  );
});
