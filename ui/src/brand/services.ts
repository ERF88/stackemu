import type { ComponentType, SVGProps } from "react";
import { AwsMark } from "@/services/aws/AwsMark";
import { KafkaMark } from "@/services/kafka/KafkaMark";
import { RabbitMark } from "@/services/rabbitmq/RabbitMark";
import { WireMockMark } from "@/services/wiremock/WireMockMark";

/** How a service is recognized in the UI: its mark, colors, and where the mark comes from. */
export type ServiceBrand = {
  id: string;
  label: string;
  color: { light: string; dark: string };
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  /** Where the icon comes from, e.g. "Simple Icons 15.x (apachekafka)" or "StackEmu (own mark)". */
  source: string;
  license: string;
};

/**
 * The single registry of service marks. Each service module adds its entry when it ships (M1+);
 * README.md beside this file records the license review behind each one.
 */
export const serviceBrands: Record<string, ServiceBrand> = {
  aws: {
    id: "aws",
    label: "AWS",
    color: { light: "#ea580c", dark: "#ea580c" },
    icon: AwsMark,
    source: "StackEmu (own mark)",
    license: "Apache-2.0",
  },
  kafka: {
    id: "kafka",
    label: "Kafka",
    color: { light: "#7c3aed", dark: "#a78bfa" },
    icon: KafkaMark,
    source: "StackEmu (own mark)",
    license: "Apache-2.0",
  },
  rabbitmq: {
    id: "rabbitmq",
    label: "RabbitMQ",
    color: { light: "#d97706", dark: "#fbbf24" },
    icon: RabbitMark,
    source: "StackEmu (own mark)",
    license: "Apache-2.0",
  },
  wiremock: {
    id: "wiremock",
    label: "WireMock",
    color: { light: "#059669", dark: "#34d399" },
    icon: WireMockMark,
    source: "StackEmu (own mark)",
    license: "Apache-2.0",
  },
};

export function brandFor(id: string): ServiceBrand | undefined {
  return serviceBrands[id];
}

/** The service's color as one CSS value that follows the theme, or undefined for a service with no brand. */
export function brandColor(id: string): string | undefined {
  const color = brandFor(id)?.color;
  return color && `light-dark(${color.light}, ${color.dark})`;
}
