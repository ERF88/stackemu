package io.github.erf88.stackemu.core.module;

import com.fasterxml.jackson.databind.JsonNode;

/** Creates the resources declared for a service; running it twice changes nothing. */
@FunctionalInterface
public interface Provisioner {
  ProvisionReport provision(ServiceConnection connection, JsonNode settings);
}
