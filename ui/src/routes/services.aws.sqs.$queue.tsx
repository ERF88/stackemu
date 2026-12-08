import { createFileRoute } from "@tanstack/react-router";
import { QueuePage } from "@/services/aws/sqs/QueuePage";

export const Route = createFileRoute("/services/aws/sqs/$queue")({ component: QueueRoute });

function QueueRoute() {
  const { queue } = Route.useParams();
  return <QueuePage queue={queue} />;
}
