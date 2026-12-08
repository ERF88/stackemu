package io.github.erf88.stackemu.core.orchestration;

/** Where a service is in its life. */
public enum ServiceStatus {
  STARTING,
  READY,
  DEGRADED,
  STOPPED,
  FAILED
}
