package io.github.erf88.stackemu.core.module;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * The container a service runs in; {@code ports.get(0)} is the primary port and must be published.
 */
public record ContainerSpec(
    String image,
    List<PortSpec> ports,
    Map<String, String> env,
    List<String> command,
    Optional<String> dataPath) {
  public ContainerSpec {
    ports = List.copyOf(ports);
    if (!ports.isEmpty() && !ports.getFirst().published())
      throw new IllegalArgumentException("the primary port of a service must be published");
    env = Map.copyOf(env);
    command = List.copyOf(command);
  }
}
