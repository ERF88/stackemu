package io.github.erf88.stackemu.core.orchestration;

import java.time.Duration;

/** How the orchestrator stops services and how often it checks their health. */
public record OrchestratorSettings(
    boolean keepServices, Duration stopTimeout, Duration pollInterval) {
  public static OrchestratorSettings defaults() {
    return new OrchestratorSettings(false, Duration.ofSeconds(10), Duration.ofMillis(500));
  }
}
