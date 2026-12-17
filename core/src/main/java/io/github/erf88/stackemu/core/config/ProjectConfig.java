package io.github.erf88.stackemu.core.config;

import java.nio.file.Path;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * A valid stackemu.yaml; {@code services} keeps the order of the file, {@code directory} is the
 * absolute, normalized project directory it was loaded from.
 */
public record ProjectConfig(
    int version,
    String project,
    Map<String, ServiceSettings> services,
    boolean persistence,
    Path directory) {
  public ProjectConfig {
    services = Collections.unmodifiableMap(new LinkedHashMap<>(services));
  }
}
