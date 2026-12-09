import { createFileRoute } from "@tanstack/react-router";
import { TOPIC_TABS, TopicPage } from "@/services/kafka/topics/TopicPage";

export const Route = createFileRoute("/services/kafka/topics/$topic")({
  validateSearch: (search: Record<string, unknown>) => ({
    tab: TOPIC_TABS.find((tab) => tab === search.tab),
  }),
  component: TopicRoute,
});

function TopicRoute() {
  const { topic } = Route.useParams();
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <TopicPage
      topic={topic}
      tab={tab ?? "overview"}
      onTabChange={(next) => navigate({ search: { tab: next } })}
    />
  );
}
