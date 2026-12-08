package io.github.erf88.stackemu.core.orchestration;

import java.util.List;

/** The services, in configuration order, and the network they share. */
public record DesiredState(String project, String network, List<DesiredService> services) {
  public DesiredState {
    services = List.copyOf(services);
  }
}
