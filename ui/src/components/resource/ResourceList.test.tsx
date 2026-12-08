import { fireEvent, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { renderWithProviders } from "@/testing/render";
import { ResourceList } from "./ResourceList";

const groups = [
  {
    id: "buckets",
    label: "Buckets",
    items: [
      { id: "uploads", label: "Uploads", to: "/buckets/uploads" },
      { id: "logs", label: "logs", to: "/buckets/logs" },
    ],
  },
  { id: "queues", label: "Queues", items: [{ id: "jobs", label: "jobs", to: "/queues/jobs" }] },
];

it("filters items case-insensitively and counts what is left", async () => {
  renderWithProviders(<ResourceList groups={groups} filterLabel="Filter" />, "/");

  expect(await screen.findByRole("heading", { name: /Buckets/ })).toHaveTextContent("2");
  fireEvent.change(screen.getByRole("searchbox", { name: "Filter" }), { target: { value: "UPLO" } });

  expect(screen.getByRole("heading", { name: /Buckets/ })).toHaveTextContent("1");
  expect(screen.getByRole("link", { name: "Uploads" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "logs" })).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: /Queues/ })).toHaveTextContent("0");
  expect(within(screen.getByRole("navigation")).queryByRole("link", { name: "jobs" })).toBeNull();
});

it("marks the active item", async () => {
  renderWithProviders(<ResourceList groups={groups} filterLabel="Filter" />, "/queues/jobs");

  expect(await screen.findByRole("link", { name: "jobs" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: "logs" })).not.toHaveAttribute("aria-current");
});
