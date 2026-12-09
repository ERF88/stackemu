import { fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderWithProviders } from "@/testing/render";
import { PayloadEditor } from "./PayloadEditor";

it("formats valid JSON and announces whether it is valid", async () => {
  const onChange = vi.fn();
  const { rerender } = renderWithProviders(
    <PayloadEditor value='{"a":1}' onChange={onChange} language="json" label="Body" />,
  );

  expect(await screen.findByRole("status")).toHaveTextContent("Valid JSON");
  fireEvent.click(screen.getByRole("button", { name: "Format" }));
  expect(onChange).toHaveBeenCalledWith('{\n  "a": 1\n}');

  rerender(<PayloadEditor value="{nope" onChange={onChange} language="json" label="Body" />);
  expect(screen.getByRole("status")).not.toHaveTextContent("Valid JSON");
  expect(screen.getByRole("button", { name: "Format" })).toBeDisabled();
});

it("offers no Format button for plain text", async () => {
  renderWithProviders(<PayloadEditor value="hello" onChange={() => {}} language="text" label="Body" />);

  expect(await screen.findByLabelText("Body")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Format" })).toBeNull();
});
