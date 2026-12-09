import { createFileRoute } from "@tanstack/react-router";
import { KafkaLayout } from "@/services/kafka/KafkaLayout";

export const Route = createFileRoute("/services/kafka")({ component: KafkaLayout });
