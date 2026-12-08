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
