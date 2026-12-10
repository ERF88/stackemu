import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderWithProviders } from "@/testing/render";
import { PayloadEditor } from "./PayloadEditor";
import { formatPayload } from "./payload-format";

it("formats valid JSON and announces whether it is valid", async () => {
  const onChange = vi.fn();
  const { rerender } = renderWithProviders(
    <PayloadEditor value='{"a":1}' onChange={onChange} language="json" label="Body" />,
  );

  expect(await screen.findByRole("status")).toHaveTextContent("Valid JSON");
  fireEvent.click(screen.getByRole("button", { name: "Format" }));
  expect(onChange).toHaveBeenCalledWith('{\n  "a": 1\n}');

  rerender(<PayloadEditor value="{nope" onChange={onChange} language="json" label="Body" />);
  const parsed = formatPayload("{nope", "json");
  expect(parsed.ok).toBe(false);
  expect(screen.getByRole("status")).toHaveTextContent(parsed.ok ? "" : parsed.error);
  expect(screen.getByRole("button", { name: "Format" })).toBeDisabled();
});

it("offers no Format button for plain text", async () => {
  renderWithProviders(<PayloadEditor value="hello" onChange={() => {}} language="text" label="Body" />);

  expect(await screen.findByLabelText("Body")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Format" })).toBeNull();
});

it("keeps its status region mounted while the language changes", async () => {
  const { rerender } = render(<PayloadEditor value="{" onChange={() => {}} language="text" label="Body" />);
  const status = await screen.findByRole("status");
  expect(status).toBeEmptyDOMElement();

  rerender(<PayloadEditor value='{"a":1}' onChange={() => {}} language="json" label="Body" />);

  expect(screen.getByRole("status")).toBe(status);
  expect(status).toHaveTextContent("Valid JSON");
});
