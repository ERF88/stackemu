import { createFileRoute } from "@tanstack/react-router";
import { GroupPage } from "@/services/kafka/groups/GroupPage";

export const Route = createFileRoute("/services/kafka/groups/$group")({
  component: GroupRoute,
});

function GroupRoute() {
  const { group } = Route.useParams();
  return <GroupPage group={group} />;
}
