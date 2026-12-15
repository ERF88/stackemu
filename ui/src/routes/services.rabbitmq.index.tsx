import { createFileRoute } from "@tanstack/react-router";
import { ChooseResource } from "@/services/rabbitmq/ChooseResource";

export const Route = createFileRoute("/services/rabbitmq/")({ component: ChooseResource });
