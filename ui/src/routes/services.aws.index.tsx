import { createFileRoute } from "@tanstack/react-router";
import { ChooseResource } from "@/services/aws/ChooseResource";

export const Route = createFileRoute("/services/aws/")({ component: ChooseResource });
