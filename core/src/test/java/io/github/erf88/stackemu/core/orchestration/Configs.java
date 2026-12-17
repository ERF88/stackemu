package io.github.erf88.stackemu.core.orchestration;

import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import io.github.erf88.stackemu.core.config.ProjectConfig;
import io.github.erf88.stackemu.core.config.ServiceSettings;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Optional;
import java.util.OptionalInt;

/** Builds configurations for orchestration tests. */
final class Configs {
  private Configs() {}

  static final Path DIRECTORY = Path.of("shop-project").toAbsolutePath().normalize();

  static ServiceSettings service(String id) {
    return new ServiceSettings(
        id, Optional.empty(), OptionalInt.empty(), JsonNodeFactory.instance.objectNode());
  }

  static ServiceSettings service(String id, int port) {
    return new ServiceSettings(
        id, Optional.empty(), OptionalInt.of(port), JsonNodeFactory.instance.objectNode());
  }

  static ProjectConfig project(String name, boolean persistence, ServiceSettings... services) {
    var map = new LinkedHashMap<String, ServiceSettings>();
    for (var service : services) map.put(service.serviceId(), service);
    return new ProjectConfig(1, name, map, persistence, DIRECTORY);
  }
}
