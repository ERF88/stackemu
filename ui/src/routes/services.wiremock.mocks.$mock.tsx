import { createFileRoute } from "@tanstack/react-router";
import { MockPage } from "@/services/wiremock/mocks/MockPage";

export const Route = createFileRoute("/services/wiremock/mocks/$mock")({ component: MockRoute });

function MockRoute() {
  const { mock } = Route.useParams();
  return <MockPage mock={mock} />;
}
