import { createFileRoute } from "@tanstack/react-router";
import { WireMockLayout } from "@/services/wiremock/WireMockLayout";

export const Route = createFileRoute("/services/wiremock")({ component: WireMockLayout });
