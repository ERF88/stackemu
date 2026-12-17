export type ServiceManifest = {
  /** Where the service's console pages live. */
  path: string;
};

/** The services that have a console in this build, by service id; the rail links only these. */
export const serviceManifest: Record<string, ServiceManifest> = {
  aws: { path: "/services/aws" },
  kafka: { path: "/services/kafka" },
  rabbitmq: { path: "/services/rabbitmq" },
  wiremock: { path: "/services/wiremock" },
};
