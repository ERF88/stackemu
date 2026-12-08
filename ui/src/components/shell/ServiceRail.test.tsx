import { screen } from "@testing-library/react";
import { Box, House } from "lucide-react";
import { expect, it } from "vitest";
import { renderWithProviders } from "@/testing/render";
import { ServiceRail } from "./ServiceRail";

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
