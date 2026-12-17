package io.github.erf88.stackemu.core.orchestration;

import java.nio.file.Path;
import java.util.List;

/** The services, in configuration order, the network they share and the project directory. */
public record DesiredState(
    String project, String network, List<DesiredService> services, Path directory) {
  public DesiredState {
    services = List.copyOf(services);
  }
}
