package io.github.erf88.stackemu.core.orchestration;

/** Why a service is failed or degraded. */
public enum FailureCause {
  DOCKER_UNAVAILABLE,
  IMAGE_UNAVAILABLE,
  PORT_IN_USE,
  PORT_CONFLICT,
  UNHEALTHY,
  PROVISIONING_FAILED,
  RUNTIME_ERROR
}
