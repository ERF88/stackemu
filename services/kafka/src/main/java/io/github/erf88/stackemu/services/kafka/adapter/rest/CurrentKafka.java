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

  /** The clients, or 409 {@code service-not-ready} while Kafka is not ready or degraded. */
  public synchronized KafkaClients clients() {
    var bootstrap =
        orchestrator
            .connection(KafkaModule.ID)
            .map(connection -> connection.internal().get(KafkaModule.PORT))
            .map(internal -> internal.host() + ":" + internal.port())
            .orElse(null);
    if (bootstrap == null) {
      close(); // Kafka went away: release its clients until it is back
      throw NotReady.problem(
          "Kafka",
          orchestrator.states().stream()
              .filter(state -> state.serviceId().equals(KafkaModule.ID))
              .findFirst());
    }
    // A new address closes the old clients; a call still using them fails once, as Kafka moved.
    if (clients == null || !bootstrap.equals(clients.bootstrap())) {
      close();
      clients = KafkaClients.connect(bootstrap);
    }
    return clients;
  }

  @PreDestroy
  synchronized void close() {
    if (clients != null) clients.close();
    clients = null;
  }
}
