import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderWithProviders } from "@/testing/render";
import { ConfirmDialog } from "./ConfirmDialog";

const dialog = (onConfirm: () => void) => (
  <ConfirmDialog
    title="Delete bucket"
    description="This cannot be undone."
    confirmLabel="Delete"
    typeToConfirm="uploads"
    onConfirm={onConfirm}
    trigger={<button type="button">Open</button>}
  />
);

it("keeps the button disabled until the name is typed, then confirms once", async () => {
  const onConfirm = vi.fn();
  renderWithProviders(dialog(onConfirm));

  fireEvent.click(await screen.findByRole("button", { name: "Open" }));
  const confirm = await screen.findByRole("button", { name: "Delete" });
  expect(confirm).toBeDisabled();

  fireEvent.change(screen.getByRole("textbox"), { target: { value: "upload" } });
  expect(confirm).toBeDisabled();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "uploads" } });
  expect(confirm).toBeEnabled();

  fireEvent.click(confirm);
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(onConfirm).toHaveBeenCalledOnce();
});

it("closes on Escape without confirming", async () => {
  const onConfirm = vi.fn();
  renderWithProviders(dialog(onConfirm));

  fireEvent.click(await screen.findByRole("button", { name: "Open" }));
  await screen.findByRole("dialog");
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(onConfirm).not.toHaveBeenCalled();
});

it("clears the typed name after a confirmed action", async () => {
  renderWithProviders(dialog(vi.fn()));

  fireEvent.click(await screen.findByRole("button", { name: "Open" }));
  fireEvent.change(await screen.findByRole("textbox"), { target: { value: "uploads" } });
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

  fireEvent.click(screen.getByRole("button", { name: "Open" }));
  expect(await screen.findByRole("textbox")).toHaveValue("");
  expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
});

it("stays open when the action rejects", async () => {
  const onConfirm = vi.fn().mockRejectedValue(new Error("boom"));
  renderWithProviders(dialog(onConfirm));

  fireEvent.click(await screen.findByRole("button", { name: "Open" }));
  fireEvent.change(await screen.findByRole("textbox"), { target: { value: "uploads" } });
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));

  await waitFor(() => expect(onConfirm).toHaveBeenCalledOnce());
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("button", { name: "Delete" })).toBeEnabled());
});
