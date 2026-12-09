package io.github.erf88.stackemu.services.kafka.adapter.rest;

import io.github.erf88.stackemu.services.kafka.application.TopicOperations;
import io.github.erf88.stackemu.services.kafka.domain.NewTopic;
import io.github.erf88.stackemu.services.kafka.domain.OutgoingRecord;
import io.github.erf88.stackemu.services.kafka.domain.ProducedRecord;
import io.github.erf88.stackemu.services.kafka.domain.TopicDetails;
import io.github.erf88.stackemu.services.kafka.domain.TopicSummary;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.PATCH;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriInfo;
import java.util.List;
import java.util.Map;
import org.eclipse.microprofile.openapi.annotations.enums.SchemaType;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

/** Topics in the Kafka console. */
@Path("/v1/services/kafka/topics")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Kafka topics")
public class TopicResource {
  private final CurrentKafka kafka;

  public TopicResource(CurrentKafka kafka) {
    this.kafka = kafka;
  }

  public record ConfigChange(
      @Schema(required = true, type = SchemaType.OBJECT) Map<String, String> config) {}

  @GET
  public List<TopicSummary> topics() {
    return operations().topics();
  }

  @POST
  @APIResponse(
      responseCode = "201",
      description = "Created",
      content = @Content(schema = @Schema(implementation = TopicSummary.class)))
  public Response create(NewTopic request, UriInfo uri) {
    var topic = operations().create(request);
    return Response.created(uri.getAbsolutePathBuilder().path(topic.name()).build())
        .entity(topic)
        .build();
  }

  @GET
  @Path("{name}")
  public TopicDetails topic(@PathParam("name") String name) {
    return operations().topic(name);
  }

  @DELETE
  @Path("{name}")
  @APIResponse(responseCode = "204", description = "No Content")
  public Response delete(@PathParam("name") String name) {
    operations().delete(name);
    return Response.noContent().build();
  }

  @PATCH
  @Path("{name}/config")
  @APIResponse(
      responseCode = "200",
      description = "OK",
      content = @Content(schema = @Schema(implementation = TopicDetails.class)))
  @APIResponse(responseCode = "400", description = "Bad Request")
  public TopicDetails configure(@PathParam("name") String name, ConfigChange change) {
    return operations().configure(name, change == null ? null : change.config());
  }

  @POST
  @Path("{name}/messages")
  public ProducedRecord produce(@PathParam("name") String name, OutgoingRecord record) {
    return operations()
        .produce(name, record == null ? new OutgoingRecord(null, null, null, null) : record);
  }

  private TopicOperations operations() {
    return new TopicOperations(kafka.clients());
  }
}
