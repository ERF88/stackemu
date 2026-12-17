package io.github.erf88.stackemu.services.wiremock.adapter.rest;

import io.github.erf88.stackemu.core.module.Endpoint;
import io.github.erf88.stackemu.core.orchestration.NotReady;
import io.github.erf88.stackemu.core.orchestration.Orchestrator;
import io.github.erf88.stackemu.services.wiremock.application.AdminClient;
import io.github.erf88.stackemu.services.wiremock.application.WireMockModule;
import jakarta.annotation.PreDestroy;
import jakarta.enterprise.context.ApplicationScoped;

/** The admin client for the running WireMock, rebuilt when its endpoint changes. */
@ApplicationScoped
public class CurrentWireMock {
  private final Orchestrator orchestrator;
  private AdminClient client;
  private Endpoint endpoint;

  public CurrentWireMock(Orchestrator orchestrator) {
    this.orchestrator = orchestrator;
  }

  /**
   * The client, or 409 {@code service-not-ready} while WireMock is not ready or degraded. A
   * replaced client is closed outside the lock, since closing waits for calls in flight.
   */
  public AdminClient client() {
    AdminClient stale;
    AdminClient current;
    synchronized (this) {
      // read under the lock so concurrent callers cannot swap clients in a stale order
      var http =
          orchestrator
              .connection(WireMockModule.ID)
              .map(connection -> connection.internal().get(WireMockModule.HTTP))
              .orElse(null);
      if (client != null && http != null && http.equals(endpoint)) {
        return client;
      }
      stale = client;
      current = http == null ? null : AdminClient.connect(http);
      client = current;
      endpoint = http;
    }
    if (stale != null) stale.close();
    if (current == null) {
      throw NotReady.problem(
          "WireMock",
          orchestrator.states().stream()
              .filter(state -> state.serviceId().equals(WireMockModule.ID))
              .findFirst());
    }
    return current;
  }

  @PreDestroy
  void close() {
    AdminClient stale;
    synchronized (this) {
      stale = client;
      client = null;
      endpoint = null;
    }
    if (stale != null) stale.close();
  }
}
