import { fireEvent, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderWithProviders } from "@/testing/render";
import { ConnectionBlock } from "./ConnectionBlock";

const groups = [
  {
    title: "AWS",
    connections: [{ key: "aws.endpoint", label: "Endpoint", value: "http://localhost:4566" }],
  },
  {
    title: "RabbitMQ",
    connections: [
      { key: "rabbitmq.host", label: "Host", value: "localhost" },
      { key: "rabbitmq.port", label: "Port", value: "5672" },
    ],
  },
];

it("copies every service's connections as .env and announces it", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  renderWithProviders(<ConnectionBlock groups={groups} />);

  fireEvent.click(await screen.findByRole("button", { name: "Copy as .env" }));

  expect(writeText).toHaveBeenCalledWith(
    "AWS_ENDPOINT=http://localhost:4566\nRABBITMQ_HOST=localhost\nRABBITMQ_PORT=5672",
  );
  expect(await screen.findByRole("status")).toHaveTextContent("Copied");
});

it("names each service's rows so a generic label like Host says whose it is", async () => {
  renderWithProviders(<ConnectionBlock groups={groups} />);

  const rabbit = (await screen.findByRole("heading", { name: "RabbitMQ" })).parentElement as HTMLElement;
  expect(within(rabbit).getByText("Host")).toBeInTheDocument();
  expect(within(rabbit).queryByText("Endpoint")).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "AWS" }).parentElement).toHaveTextContent("Endpoint");
});
