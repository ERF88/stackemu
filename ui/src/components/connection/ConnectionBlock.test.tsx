import { fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderWithProviders } from "@/testing/render";
import { ConnectionBlock } from "./ConnectionBlock";

it("copies the connections as .env and announces it", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  renderWithProviders(
    <ConnectionBlock
      connections={[{ key: "aws.endpoint", label: "Endpoint", value: "http://localhost:4566" }]}
    />,
  );

  fireEvent.click(await screen.findByRole("button", { name: "Copy as .env" }));

  expect(writeText).toHaveBeenCalledWith("AWS_ENDPOINT=http://localhost:4566");
  expect(await screen.findByRole("status")).toHaveTextContent("Copied");
});
