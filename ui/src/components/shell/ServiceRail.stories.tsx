import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box, Cloud, House, Rabbit, Waves } from "lucide-react";
import { ServiceRail } from "./ServiceRail";

const items = [
  { id: "home", label: "Overview", href: "/", icon: House },
  { id: "aws", label: "AWS", href: "/services/aws", icon: Cloud, color: "#d97706", status: "ready" as const },
  {
    id: "kafka",
    label: "Kafka",
    href: "/services/kafka",
    icon: Waves,
    color: "#0f766e",
    status: "starting" as const,
  },
  {
    id: "rabbitmq",
    label: "RabbitMQ",
    href: "/services/rabbitmq",
    icon: Rabbit,
    color: "#ea580c",
    status: "failed" as const,
  },
  {
    id: "wiremock",
    label: "WireMock",
    href: "/services/wiremock",
    icon: Box,
    color: "#7c3aed",
    status: "degraded" as const,
  },
];

const meta = {
  component: ServiceRail,
  args: { items, current: "home" },
  decorators: [(Story) => <div className="h-96">{Story()}</div>],
} satisfies Meta<typeof ServiceRail>;
export default meta;
type Story = StoryObj<typeof meta>;

export const OnOverview: Story = {};
export const OnAService: Story = { args: { current: "kafka" } };
export const NoServices: Story = { args: { items: items.slice(0, 1) } };
export const Dark: Story = { args: { current: "aws" }, globals: { theme: "dark" } };
