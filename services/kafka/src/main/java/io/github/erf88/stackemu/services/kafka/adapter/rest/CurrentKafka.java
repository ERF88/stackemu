package io.github.erf88.stackemu.services.kafka.adapter.rest;

import io.github.erf88.stackemu.core.orchestration.NotReady;
import io.github.erf88.stackemu.core.orchestration.Orchestrator;
import io.github.erf88.stackemu.services.kafka.application.KafkaClients;
import io.github.erf88.stackemu.services.kafka.application.KafkaModule;
import jakarta.annotation.PreDestroy;
import jakarta.enterprise.context.ApplicationScoped;

/** The clients for the running Kafka service, rebuilt when its bootstrap address changes. */
@ApplicationScoped
public class CurrentKafka {
  private final Orchestrator orchestrator;
  private KafkaClients clients;

  public CurrentKafka(Orchestrator orchestrator) {
    this.orchestrator = orchestrator;
  }

  /**
   * The clients, or 409 {@code service-not-ready} while Kafka is not ready or degraded. Replaced
   * clients are closed outside the lock, since closing waits for calls in flight.
   */
  public KafkaClients clients() {
    KafkaClients stale;
    KafkaClients current;
    synchronized (this) {
      // read under the lock so concurrent callers cannot swap clients in a stale order
      var bootstrap =
          orchestrator
              .connection(KafkaModule.ID)
              .map(connection -> connection.internal().get(KafkaModule.PORT))
              .map(internal -> internal.host() + ":" + internal.port())
              .orElse(null);
      if (clients != null && clients.bootstrap().equals(bootstrap)) return clients;
      // Kafka went away or moved: a call still using the old clients fails once.
      stale = clients;
      current = bootstrap == null ? null : KafkaClients.connect(bootstrap);
      clients = current;
    }
    if (stale != null) stale.close();
    if (current == null) {
      throw NotReady.problem(
          "Kafka",
          orchestrator.states().stream()
              .filter(state -> state.serviceId().equals(KafkaModule.ID))
              .findFirst());
    }
    return current;
  }

  @PreDestroy
  void close() {
    KafkaClients stale;
    synchronized (this) {
      stale = clients;
      clients = null;
    }
    if (stale != null) stale.close();
  }
}
