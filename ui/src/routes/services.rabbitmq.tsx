import { createFileRoute } from "@tanstack/react-router";
import { RabbitLayout } from "@/services/rabbitmq/RabbitLayout";

export const Route = createFileRoute("/services/rabbitmq")({ component: RabbitLayout });
