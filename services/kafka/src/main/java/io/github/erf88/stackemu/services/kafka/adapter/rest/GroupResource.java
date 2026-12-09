package io.github.erf88.stackemu.services.kafka.adapter.rest;

import io.github.erf88.stackemu.services.kafka.application.GroupOperations;
import io.github.erf88.stackemu.services.kafka.domain.GroupDetails;
import io.github.erf88.stackemu.services.kafka.domain.GroupSummary;
import io.github.erf88.stackemu.services.kafka.domain.OffsetReset;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import java.util.List;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

/** Consumer groups in the Kafka console. */
@Path("/v1/services/kafka/groups")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "Kafka groups")
public class GroupResource {
  private final CurrentKafka kafka;

  public GroupResource(CurrentKafka kafka) {
    this.kafka = kafka;
  }

  @GET
  public List<GroupSummary> groups() {
    return operations().groups();
  }

  @GET
  @Path("{group}")
  public GroupDetails group(@PathParam("group") String group) {
    return operations().group(group);
  }

  @POST
  @Path("{group}/offsets/reset")
  @APIResponse(
      responseCode = "200",
      description = "OK",
      content = @Content(schema = @Schema(implementation = GroupDetails.class)))
  @APIResponse(responseCode = "404", description = "Not Found")
  @APIResponse(responseCode = "409", description = "Conflict")
  public GroupDetails reset(@PathParam("group") String group, OffsetReset reset) {
    return operations().reset(group, reset);
  }

  private GroupOperations operations() {
    return new GroupOperations(kafka.clients());
  }
}
