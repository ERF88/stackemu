import { createFileRoute } from "@tanstack/react-router";
import { RequestPage } from "@/services/wiremock/journal/RequestPage";

export const Route = createFileRoute("/services/wiremock/requests/$request")({ component: RequestRoute });

function RequestRoute() {
  const { request } = Route.useParams();
  // keyed so that moving to another request never shows the previous one's data
  return <RequestPage key={request} request={request} />;
}
