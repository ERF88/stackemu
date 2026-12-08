package io.github.erf88.stackemu.core.orchestration;

/** One step that brings the Docker host to the desired state. */
public sealed interface Action {
  record Create(DesiredService service) implements Action {}

  record Replace(ManagedContainer old, DesiredService service) implements Action {}

  record Adopt(ManagedContainer container, DesiredService service) implements Action {}

  record Remove(ManagedContainer container) implements Action {}
}
