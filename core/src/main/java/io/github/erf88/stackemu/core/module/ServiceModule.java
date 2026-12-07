package io.github.erf88.stackemu.core.module;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;

/** A service StackEmu can run: what to start, how to configure it, and what to tell the app. */
public interface ServiceModule {
  ServiceDescriptor descriptor();

  /** JSON Schema of the {@code services.<id>} body in stackemu.yaml, without image and port. */
  JsonNode configSchema();

  Provisioner provisioner();

  /** What the developer's application needs to reach this service. */
  List<ConnectionInfo> connections(ServiceConnection connection);
}
