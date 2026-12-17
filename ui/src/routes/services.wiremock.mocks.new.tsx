import { createFileRoute } from "@tanstack/react-router";
import { NewMockPage } from "@/services/wiremock/mocks/NewMockPage";

export const Route = createFileRoute("/services/wiremock/mocks/new")({
  validateSearch: (search: Record<string, unknown>): { from?: string } =>
    typeof search.from === "string" ? { from: search.from } : {},
  component: NewMockRoute,
});

function NewMockRoute() {
  const { from } = Route.useSearch();
  // keyed so that moving to another request starts that mock afresh
  return <NewMockPage key={from} from={from} />;
}
