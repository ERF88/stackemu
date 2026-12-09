import { createFileRoute } from "@tanstack/react-router";
import { ChooseResource } from "@/services/kafka/ChooseResource";

export const Route = createFileRoute("/services/kafka/")({ component: ChooseResource });
