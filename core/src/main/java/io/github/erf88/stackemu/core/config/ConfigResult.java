package io.github.erf88.stackemu.core.config;

import java.nio.file.Path;
import java.util.List;

/** The outcome of reading stackemu.yaml. */
public sealed interface ConfigResult {
  record Loaded(ProjectConfig config) implements ConfigResult {}

  record Missing(Path expected) implements ConfigResult {}

  record Invalid(List<ConfigError> errors) implements ConfigResult {
    public Invalid {
      errors = List.copyOf(errors);
    }
  }
}
