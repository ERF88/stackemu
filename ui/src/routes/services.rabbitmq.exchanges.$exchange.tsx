import { createFileRoute } from "@tanstack/react-router";
import { ExchangePage } from "@/services/rabbitmq/exchanges/ExchangePage";

export const Route = createFileRoute("/services/rabbitmq/exchanges/$exchange")({
  component: ExchangeRoute,
});

function ExchangeRoute() {
  const { exchange } = Route.useParams();
  return <ExchangePage exchange={exchange} />;
}
