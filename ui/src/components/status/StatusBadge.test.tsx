import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { renderWithProviders } from "@/testing/render";
import { StatusBadge } from "./StatusBadge";

it("shows the status as text and an icon hidden from screen readers", async () => {
  renderWithProviders(<StatusBadge status="failed" />);

  const badge = await screen.findByText("Failed");
  expect(badge.closest("[data-status]")?.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
});
