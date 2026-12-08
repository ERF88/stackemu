package io.github.erf88.stackemu.services.aws.adapter.rest;

import io.github.erf88.stackemu.core.orchestration.Orchestrator;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.aws.application.AwsClients;
import io.github.erf88.stackemu.services.aws.application.AwsModule;
import jakarta.annotation.PreDestroy;
import jakarta.enterprise.context.ApplicationScoped;
import java.net.URI;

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
            .orElseThrow(
                () ->
                    new StackEmuProblem(
                        "service-not-ready",
                        409,
                        "AWS is not ready yet; see its status on the overview"));
    if (!current.equals(endpoint)) {
      close();
      clients = AwsClients.connect(current);
      endpoint = current;
    }
    return clients;
  }

  @PreDestroy
  synchronized void close() {
    if (clients != null) clients.close();
    clients = null;
    endpoint = null;
  }
}
