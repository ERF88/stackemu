import { createFileRoute } from "@tanstack/react-router";
import { QUEUE_TABS, QueuePage } from "@/services/rabbitmq/queues/QueuePage";

export const Route = createFileRoute("/services/rabbitmq/queues/$queue")({
  validateSearch: (search: Record<string, unknown>) => ({
    tab: QUEUE_TABS.find((tab) => tab === search.tab),
  }),
  component: QueueRoute,
});

function QueueRoute() {
  const { queue } = Route.useParams();
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <QueuePage
      queue={queue}
      tab={tab ?? "overview"}
      onTabChange={(next) => navigate({ search: { tab: next } })}
    />
  );
}
