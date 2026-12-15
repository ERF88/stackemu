package io.github.erf88.stackemu.services.rabbitmq.adapter.rest;

import io.github.erf88.stackemu.core.module.Endpoint;
import io.github.erf88.stackemu.core.orchestration.NotReady;
import io.github.erf88.stackemu.core.orchestration.Orchestrator;
import io.github.erf88.stackemu.services.rabbitmq.application.ManagementClient;
import io.github.erf88.stackemu.services.rabbitmq.application.RabbitModule;
import jakarta.annotation.PreDestroy;
import jakarta.enterprise.context.ApplicationScoped;

/** The management client for the running RabbitMQ, rebuilt when its endpoint changes. */
@ApplicationScoped
public class CurrentRabbit {
  private final Orchestrator orchestrator;
  private ManagementClient client;
  private Endpoint endpoint;

  public CurrentRabbit(Orchestrator orchestrator) {
    this.orchestrator = orchestrator;
  }

  /**
   * The client, or 409 {@code service-not-ready} while RabbitMQ is not ready or degraded. A
   * replaced client is closed outside the lock, since closing waits for calls in flight.
   */
  public ManagementClient client() {
    ManagementClient stale;
    ManagementClient current;
    synchronized (this) {
      // read under the lock so concurrent callers cannot swap clients in a stale order
      var management =
          orchestrator
              .connection(RabbitModule.ID)
              .map(connection -> connection.internal().get(RabbitModule.MANAGEMENT))
              .orElse(null);
      if (client != null && management != null && management.equals(endpoint)) {
        return client;
      }
      stale = client;
      current =
          management == null
              ? null
              : ManagementClient.connect(management, RabbitModule.USER, RabbitModule.PASSWORD);
      client = current;
      endpoint = management;
    }
    if (stale != null) stale.close();
    if (current == null) {
      throw NotReady.problem(
          "RabbitMQ",
          orchestrator.states().stream()
              .filter(state -> state.serviceId().equals(RabbitModule.ID))
              .findFirst());
    }
    return current;
  }

  @PreDestroy
  void close() {
    ManagementClient stale;
    synchronized (this) {
      stale = client;
      client = null;
      endpoint = null;
    }
    if (stale != null) stale.close();
  }
}
