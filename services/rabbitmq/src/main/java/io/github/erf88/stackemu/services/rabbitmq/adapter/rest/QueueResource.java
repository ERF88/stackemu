package io.github.erf88.stackemu.services.rabbitmq.adapter.rest;

import io.github.erf88.stackemu.services.rabbitmq.application.ManagementClient;
import io.github.erf88.stackemu.services.rabbitmq.application.Messages;
import io.github.erf88.stackemu.services.rabbitmq.application.QueueOperations;
import io.github.erf88.stackemu.services.rabbitmq.domain.NewQueue;
import io.github.erf88.stackemu.services.rabbitmq.domain.PeekRequest;
import io.github.erf88.stackemu.services.rabbitmq.domain.PeekedMessage;
import io.github.erf88.stackemu.services.rabbitmq.domain.QueueDetails;
import io.github.erf88.stackemu.services.rabbitmq.domain.QueueSummary;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriInfo;
import java.net.URI;
import java.util.List;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

/** Queues in the RabbitMQ console. */
@Path("/v1/services/rabbitmq/queues")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "RabbitMQ queues")
public class QueueResource {
  private final CurrentRabbit rabbit;

  public QueueResource(CurrentRabbit rabbit) {
    this.rabbit = rabbit;
  }

  @GET
  public List<QueueSummary> queues() {
    return QueueOperations.list(rabbit.client());
  }

  @POST
  @APIResponse(
      responseCode = "201",
      description = "Created",
      content = @Content(schema = @Schema(implementation = QueueDetails.class)))
  public Response create(NewQueue request, UriInfo uri) {
    RequestBodies.required(request);
    var queue = QueueOperations.create(rabbit.client(), request);
    var location =
        URI.create(
            uri.getAbsolutePath().toString().replaceAll("/$", "")
                + "/"
                + ManagementClient.segment(queue.summary().name()));
    return Response.created(location).entity(queue).build();
  }

  @GET
  @Path("{name}")
  public QueueDetails queue(@PathParam("name") String name) {
    return QueueOperations.get(rabbit.client(), name);
  }

  @DELETE
  @Path("{name}")
  @APIResponse(responseCode = "204", description = "No Content")
  public Response delete(@PathParam("name") String name) {
    QueueOperations.delete(rabbit.client(), name);
    return Response.noContent().build();
  }

  @DELETE
  @Path("{name}/messages")
  @APIResponse(responseCode = "204", description = "No Content")
  public Response purge(@PathParam("name") String name) {
    QueueOperations.purge(rabbit.client(), name);
    return Response.noContent().build();
  }

  @POST
  @Path("{name}/messages/peek")
  @APIResponse(
      responseCode = "200",
      description = "The oldest messages, put back in the queue",
      content = @Content(schema = @Schema(implementation = PeekedMessage[].class)))
  public List<PeekedMessage> peek(@PathParam("name") String name, PeekRequest request) {
    RequestBodies.required(request);
    return Messages.peek(rabbit.client(), name, request.count());
  }
}
