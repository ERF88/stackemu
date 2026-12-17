package io.github.erf88.stackemu.core.module;

import com.fasterxml.jackson.databind.JsonNode;
import java.nio.file.Path;

/**
 * Creates the resources declared for a service; running it twice changes nothing. Relative paths in
 * {@code settings} resolve against {@code projectDir}, the directory that holds {@code
 * stackemu.yaml}.
 */
@FunctionalInterface
public interface Provisioner {
  ProvisionReport provision(ServiceConnection connection, JsonNode settings, Path projectDir);
}
