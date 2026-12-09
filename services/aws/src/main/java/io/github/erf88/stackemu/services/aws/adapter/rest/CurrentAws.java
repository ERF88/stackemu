package io.github.erf88.stackemu.services.aws.adapter.rest;

import io.github.erf88.stackemu.core.orchestration.Failure;
import io.github.erf88.stackemu.core.orchestration.Orchestrator;
import io.github.erf88.stackemu.core.orchestration.ServiceState;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.aws.application.AwsClients;
import io.github.erf88.stackemu.services.aws.application.AwsModule;
import jakarta.annotation.PreDestroy;
import jakarta.enterprise.context.ApplicationScoped;
import java.net.URI;
import java.util.Optional;

/** The SDK clients for the running AWS service, rebuilt when its endpoint changes. */
@ApplicationScoped
public class CurrentAws {
  private final Orchestrator orchestrator;
  private URI endpoint;
  private AwsClients clients;

  public CurrentAws(Orchestrator orchestrator) {
    this.orchestrator = orchestrator;
  }

  /** The clients, or 409 {@code service-not-ready} while AWS is not ready or degraded. */
  public synchronized AwsClients clients() {
    var current =
        orchestrator
            .connection(AwsModule.ID)
            .map(connection -> connection.internal().get(AwsModule.PORT))
            .map(internal -> URI.create("http://" + internal.host() + ":" + internal.port()))
            .orElse(null);
    if (current == null) {
      close(); // AWS went away: release its clients until it is back
      throw new StackEmuProblem(
          "service-not-ready",
          409,
          notReadyDetail(
              orchestrator.states().stream()
                  .filter(state -> state.serviceId().equals(AwsModule.ID))
                  .findFirst()));
    }
    // A new endpoint closes the old clients; a call still using them fails once, as AWS moved.
    if (!current.equals(endpoint)) {
      close();
      clients = AwsClients.connect(current);
      endpoint = current;
    }
    return clients;
  }

  /** Why AWS cannot answer: not declared, starting, failed (with the reason) or stopped. */
  static String notReadyDetail(Optional<ServiceState> state) {
    return state
        .map(
            aws ->
                switch (aws.status()) {
                  case STARTING -> "AWS is starting";
                  case FAILED ->
                      "AWS failed: "
                          + aws.failure().map(Failure::detail).orElse("see the overview");
                  case STOPPED -> "AWS is stopped";
                  default -> "AWS is not ready yet";
                })
        .orElse("AWS is not declared in stackemu.yaml");
  }

  @PreDestroy
  synchronized void close() {
    if (clients != null) clients.close();
    clients = null;
    endpoint = null;
  }
}
