package io.github.erf88.stackemu.core.config;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/** A valid stackemu.yaml; {@code services} keeps the order of the file. */
public record ProjectConfig(
    int version, String project, Map<String, ServiceSettings> services, boolean persistence) {
  public ProjectConfig {
    services = Collections.unmodifiableMap(new LinkedHashMap<>(services));
  }
}
