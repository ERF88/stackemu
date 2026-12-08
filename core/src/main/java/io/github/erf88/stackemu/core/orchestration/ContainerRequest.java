package io.github.erf88.stackemu.core.orchestration;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Everything needed to create one service container. */
public record ContainerRequest(
    String name,
    String image,
    String network,
    String alias,
    Map<String, String> env,
    List<String> command,
    List<PortBinding> ports,
    Optional<VolumeMount> volume,
    Map<String, String> labels) {
  public ContainerRequest {
    env = Map.copyOf(env);
    command = List.copyOf(command);
    ports = List.copyOf(ports);
    labels = Map.copyOf(labels);
  }
}
