/** One StackEmu container per fixture project, each on its own local port. */
export const stacks = {
  missing: { fixture: "missing", url: "http://localhost:17071" },
  invalid: { fixture: "invalid", url: "http://localhost:17072" },
  empty: { fixture: "empty", url: "http://localhost:17073" },
  aws: { fixture: "aws", url: "http://localhost:17074" },
  // a per-run copy that the reload test edits (see global-setup); its own project and AWS port keep it apart from `aws`
  awsReload: { fixture: ".run/aws-reload", url: "http://localhost:17075" },
  kafka: { fixture: "kafka", url: "http://localhost:17076" },
  rabbitmq: { fixture: "rabbitmq", url: "http://localhost:17077" },
  wiremock: { fixture: "wiremock", url: "http://localhost:17078" },
} as const;

export const LABEL = "dev.stackemu.e2e=true";

/** Projects the e2e fixtures declare services for; teardown removes what StackEmu started for them. */
export const PROJECTS = ["e2e-aws", "e2e-aws-reload", "e2e-empty", "e2e-kafka", "e2e-rabbitmq", "e2e-wiremock"];

export const RELOAD_FIXTURE = "fixtures/.run/aws-reload";
