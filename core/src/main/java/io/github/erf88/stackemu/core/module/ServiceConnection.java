package io.github.erf88.stackemu.core.module;

import java.util.Map;

/**
 * How to reach a service, by port name: {@code internal} from StackEmu itself, {@code external}
 * from the developer's application. The same type serves managed and external services.
 */
public record ServiceConnection(
    String serviceId,
    Map<String, Endpoint> internal,
    Map<String, Endpoint> external,
    Map<String, String> credentials) {
  public ServiceConnection {
    internal = Map.copyOf(internal);
    external = Map.copyOf(external);
    credentials = Map.copyOf(credentials);
  }
}
