import { screen, within } from "@testing-library/react";
import { delay, HttpResponse, http } from "msw";
import { expect, it } from "vitest";
import { server } from "@/test/server";
import { renderWithProviders } from "@/testing/render";
import { rabbitFixtures, rabbitHandlers } from "../mocks";
import { AddBindingDialog } from "./AddBindingDialog";

it("showsLoadingWhileTheChoicesArrive", async () => {
  let release = () => {};
  const arrived = new Promise<void>((resolve) => {
    release = resolve;
  });
  server.use(
    http.get("/api/v1/services/rabbitmq/exchanges", async () => {
      await arrived;
      await delay(0);
      return HttpResponse.json(rabbitFixtures.exchanges);
    }),
    ...rabbitHandlers,
  );
  renderWithProviders(<AddBindingDialog fixed={{ queue: "invoices" }} open onOpenChange={() => {}} />);
  const dialog = within(await screen.findByRole("dialog"));
  const select = dialog.getByLabelText("Exchange");
  expect(select).toBeDisabled();
  expect(within(select).getByRole("option", { name: "Loading…" })).toBeInTheDocument();

  release();
  expect(await within(select).findByRole("option", { name: "events" })).toBeInTheDocument();
  expect(select).toBeEnabled();
});
