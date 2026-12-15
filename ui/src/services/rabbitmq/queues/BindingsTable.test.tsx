import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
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
