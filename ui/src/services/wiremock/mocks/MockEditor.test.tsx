import { EditorView } from "@codemirror/view";
import { act, fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderWithProviders } from "@/testing/render";
import type { Mapping } from "../api";
import { MockEditor } from "./MockEditor";

const initial: Mapping = {
  request: { method: "GET", url: "/x" },
  response: { status: 200, headers: { A: "1", B: "2" } },
};

const openTab = (tab: HTMLElement) => fireEvent.mouseDown(tab, { button: 0 });

const setJson = (text: string) => {
  const view = EditorView.findFromDOM(screen.getByRole("textbox", { name: "Mock JSON" }));
  if (!view) throw new Error("no editor");
  act(() => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } }));
};

const render = () => renderWithProviders(<MockEditor initial={initial} onSave={vi.fn()} saving={false} />);

it("explainsAnInvalidJsonAsSoonAsItIsInvalid", async () => {
  render();
  openTab(await screen.findByRole("tab", { name: "JSON" }));
  await screen.findByRole("textbox", { name: "Mock JSON" });

  setJson("{nope");

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("The JSON is not valid");
  const save = screen.getByRole("button", { name: "Save" });
  expect(save).toBeDisabled();
  expect(save.getAttribute("aria-describedby")).toBe(alert.id);
});

it("explainsAStatusOutsideTheValidRange", async () => {
  render();
  const status = await screen.findByLabelText("Status");

  for (const value of ["", "99", "600", "20.5"]) {
    fireEvent.change(status, { target: { value } });
    expect(status).toHaveAttribute("aria-invalid", "true");
    const hint = screen.getByText("Status must be a whole number from 100 to 599.");
    expect(status.getAttribute("aria-describedby")).toBe(hint.id);
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  }

  fireEvent.change(status, { target: { value: "599" } });
  expect(status).not.toHaveAttribute("aria-invalid", "true");
  expect(screen.queryByText(/Status must be/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
});

it("neverWritesAnInvalidStatusIntoTheJson", async () => {
  render();
  fireEvent.change(await screen.findByLabelText("Status"), { target: { value: "" } });

  openTab(screen.getByRole("tab", { name: "JSON" }));

  const editor = await screen.findByRole("textbox", { name: "Mock JSON" });
  expect(editor).toHaveTextContent('"status": 200');
});

it("numbersTheHeaderRowsInTheirLabels", async () => {
  render();

  expect(await screen.findByLabelText("Header 1 name")).toHaveValue("A");
  expect(screen.getByLabelText("Header 2 value")).toHaveValue("2");
  expect(screen.getByRole("button", { name: "Remove header 2" })).toBeInTheDocument();
});

it("flagsARepeatedHeaderName", async () => {
  render();
  const second = await screen.findByLabelText("Header 2 name");

  fireEvent.change(second, { target: { value: "a" } }); // header names ignore case

  expect(second).toHaveAttribute("aria-invalid", "true");
  expect(second).toHaveAccessibleDescription("This header is already set above.");
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
});
