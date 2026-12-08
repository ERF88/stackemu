package io.github.erf88.stackemu.core.orchestration;

import io.github.erf88.stackemu.core.module.ConnectionInfo;
import java.util.List;
import java.util.Optional;

/** A service's current status and how the developer's application reaches it. */
public record ServiceState(
    String serviceId,
    ServiceStatus status,
    Optional<Failure> failure,
    String image,
    List<ConnectionInfo> connections) {
  public ServiceState {
    connections = List.copyOf(connections);
  }
}
