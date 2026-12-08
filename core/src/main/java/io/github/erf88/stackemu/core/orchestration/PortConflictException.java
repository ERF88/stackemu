package io.github.erf88.stackemu.core.orchestration;

import java.util.Set;

/** Two declared services want the same host port. */
public final class PortConflictException extends RuntimeException {
  private final int port;
  private final Set<String> serviceIds;

  public PortConflictException(int port, Set<String> serviceIds) {
    super(
        "host port "
            + port
            + " is declared by "
            + String.join(" and ", serviceIds.stream().sorted().toList()));
    this.port = port;
    this.serviceIds = Set.copyOf(serviceIds);
  }

  public int port() {
    return port;
  }

  public Set<String> serviceIds() {
    return serviceIds;
  }
}
