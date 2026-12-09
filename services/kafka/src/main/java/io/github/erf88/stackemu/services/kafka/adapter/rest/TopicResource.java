package io.github.erf88.stackemu.services.kafka.adapter.rest;

import io.github.erf88.stackemu.services.kafka.domain.TopicSummary;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import java.util.List;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

/** Topics in the Kafka console. */
@Path("/v1/services/kafka/topics")
@Produces(MediaType.APPLICATION_JSON)
@Tag(name = "Kafka topics")
public class TopicResource {
  private final CurrentKafka kafka;

  public TopicResource(CurrentKafka kafka) {
    this.kafka = kafka;
  }

  @GET
  public List<TopicSummary> topics() {
    kafka.clients();
    return List.of();
  }
}
