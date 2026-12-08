package io.github.erf88.stackemu.core.orchestration;

import java.time.Duration;

/**
 * How the orchestrator stops services, how often it checks their health, and how long the whole
 * shutdown may take.
 */
public record OrchestratorSettings(
    boolean keepServices, Duration stopTimeout, Duration pollInterval, Duration shutdownTimeout) {
  public static OrchestratorSettings defaults() {
    return new OrchestratorSettings(
        false, Duration.ofSeconds(10), Duration.ofMillis(500), Duration.ofSeconds(25));
  }
}
