package io.github.erf88.stackemu.core.testing;

import io.github.erf88.stackemu.core.module.Endpoint;
import io.github.erf88.stackemu.core.module.HealthCheck;
import io.github.erf88.stackemu.core.runtime.HealthProbe;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

/** Healthy unless the endpoint's port was marked unhealthy; records the endpoints probed. */
public final class FakeHealthProbe implements HealthProbe {
  private final Set<Integer> unhealthyPorts = ConcurrentHashMap.newKeySet();
  private final List<Endpoint> probed = new CopyOnWriteArrayList<>();

  public FakeHealthProbe unhealthy(int port) {
    unhealthyPorts.add(port);
    return this;
  }

  public List<Endpoint> probed() {
    return probed;
  }

  @Override
  public boolean isHealthy(HealthCheck check, Endpoint endpoint) {
    probed.add(endpoint);
    return !unhealthyPorts.contains(endpoint.port());
  }
}
