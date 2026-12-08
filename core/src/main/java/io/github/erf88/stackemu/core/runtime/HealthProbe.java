package io.github.erf88.stackemu.core.runtime;

import io.github.erf88.stackemu.core.module.Endpoint;
import io.github.erf88.stackemu.core.module.HealthCheck;

/** Checks one service endpoint once. */
public interface HealthProbe {
  boolean isHealthy(HealthCheck check, Endpoint endpoint);
}
