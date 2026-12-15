package io.github.erf88.stackemu.services.rabbitmq.adapter.rest;

import io.github.erf88.stackemu.services.rabbitmq.domain.QueueSummary;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import java.util.List;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

/** Queues in the RabbitMQ console. */
@Path("/v1/services/rabbitmq/queues")
@Produces(MediaType.APPLICATION_JSON)
@Tag(name = "RabbitMQ queues")
public class QueueResource {
  private final CurrentRabbit rabbit;

  public QueueResource(CurrentRabbit rabbit) {
    this.rabbit = rabbit;
  }

  @GET
  public List<QueueSummary> queues() {
    rabbit.client();
    return List.of();
  }
}
