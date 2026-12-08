import { createFileRoute } from "@tanstack/react-router";
import { AwsLayout } from "@/services/aws/AwsLayout";

export const Route = createFileRoute("/services/aws")({ component: AwsLayout });
