import type { Activity, ConnectionInfo, PlatformView, ServiceView } from "@/api/types";

export const connections: ConnectionInfo[] = [
  { key: "aws.endpoint", label: "Endpoint", value: "http://localhost:4566" },
  { key: "aws.region", label: "Region", value: "us-east-1" },
  { key: "aws.access-key-id", label: "Access key", value: "test" },
];

export const service = (overrides: Partial<ServiceView> = {}): ServiceView => ({
  id: "aws",
  displayName: "AWS",
  color: "#d97706",
  status: "ready",
  image: "ministackorg/ministack:1.3.0",
  connections,
  ...overrides,
});

export const services: ServiceView[] = [
  service(),
  service({
    id: "kafka",
    displayName: "Kafka",
    color: "#0f766e",
    status: "starting",
    image: "apache/kafka:4.1.0",
  }),
  service({
    id: "rabbitmq",
    displayName: "RabbitMQ",
    color: "#ea580c",
    status: "failed",
    image: "rabbitmq:4.1-management",
    failure: {
      cause: "PORT_IN_USE",
      detail:
        "host port 5672 is already in use; choose another with port: under services.rabbitmq in stackemu.yaml",
    },
  }),
  service({
    id: "wiremock",
    displayName: "WireMock",
    color: "#7c3aed",
    status: "degraded",
    image: "wiremock/wiremock:3.13.3-alpine",
    failure: { cause: "PROVISIONING_FAILED", detail: "mappings/orders.json" },
  }),
];

export const activity: Activity[] = [
  {
    at: "2026-12-07T21:02:11Z",
    level: "INFO",
    messageKey: "activity.serviceReady",
    args: { service: "aws" },
  },
  {
    at: "2026-12-07T21:02:09Z",
    level: "WARN",
    messageKey: "activity.provisioningFailed",
    args: { service: "wiremock", detail: "mappings/orders.json" },
  },
  {
    at: "2026-12-07T21:02:05Z",
    level: "ERROR",
    messageKey: "activity.serviceFailed",
    args: { service: "rabbitmq", detail: "host port 5672 is already in use" },
  },
  {
    at: "2026-12-07T21:02:01Z",
    level: "INFO",
    messageKey: "activity.configReloaded",
    args: { state: "loaded" },
  },
];

export const platform = (overrides: Partial<PlatformView> = {}): PlatformView => ({
  runtime: { available: true },
  config: { state: "loaded", project: "shop", persistence: true, errors: [] },
  services,
  activity,
  ...overrides,
});
