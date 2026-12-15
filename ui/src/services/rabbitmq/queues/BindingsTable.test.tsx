import { fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderWithProviders } from "@/testing/render";
import { rabbitKeys } from "../api";
import { rabbitFixtures } from "../mocks";
import { BindingsTable } from "./BindingsTable";

const binding = (queue: string) => ({ exchange: "events", queue, routingKey: "#", propertiesKey: "#" });

it("marksADestinationThatIsNoQueueAsAnExchange", async () => {
  const { queryClient } = renderWithProviders(
    <BindingsTable bindings={[binding("invoices"), binding("audit")]} />,
  );
  queryClient.setQueryData(rabbitKeys.queues, rabbitFixtures.queues);

  const audit = await screen.findByRole("row", { name: /audit/ });
  expect(audit).toHaveTextContent("exchange");
  expect(screen.getByRole("row", { name: /invoices/ })).not.toHaveTextContent("exchange");
});

it("namesEachRemoveButtonAfterItsOwnBinding", async () => {
  const onRemove = vi.fn();
  const orders = {
    exchange: "orders",
    queue: "orders.process",
    routingKey: "order.*.created",
    propertiesKey: "k1",
  };
  const audit = { exchange: "events", queue: "audit", routingKey: "#", propertiesKey: "k2" };
  renderWithProviders(<BindingsTable bindings={[orders, audit]} onRemove={onRemove} />);

  fireEvent.click(
    await screen.findByRole("button", {
      name: "Remove binding from orders to orders.process with key order.*.created",
    }),
  );

  expect(onRemove).toHaveBeenCalledExactlyOnceWith(orders);
  expect(
    screen.getByRole("button", { name: "Remove binding from events to audit with key #" }),
  ).toBeInTheDocument();
});
