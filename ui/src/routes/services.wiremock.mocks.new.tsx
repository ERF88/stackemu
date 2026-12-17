import { createFileRoute } from "@tanstack/react-router";

/** Placeholder until the mock form lands (Task 8), which keeps the `from` search. */
export const Route = createFileRoute("/services/wiremock/mocks/new")({
  validateSearch: (search: Record<string, unknown>): { from?: string } =>
    typeof search.from === "string" ? { from: search.from } : {},
  component: () => null,
});
