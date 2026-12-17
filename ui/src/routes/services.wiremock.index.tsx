import { createFileRoute } from "@tanstack/react-router";
import { JournalPage } from "@/services/wiremock/journal/JournalPage";

export const Route = createFileRoute("/services/wiremock/")({ component: JournalPage });
