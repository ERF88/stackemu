import { createFileRoute } from "@tanstack/react-router";
import { TopicPage } from "@/services/aws/sns/TopicPage";

export const Route = createFileRoute("/services/aws/sns/$topic")({ component: TopicRoute });

function TopicRoute() {
  const { topic } = Route.useParams();
  return <TopicPage topic={topic} />;
}
