package io.github.erf88.stackemu.core.orchestration;

import io.github.erf88.stackemu.core.config.ServiceSettings;
import io.github.erf88.stackemu.core.module.ServiceModule;

/** A service as the configuration wants it. */
public record DesiredService(
    ServiceModule module, ServiceSettings settings, ContainerRequest request, String specHash) {
  public String serviceId() {
    return module.descriptor().id();
  }
}
