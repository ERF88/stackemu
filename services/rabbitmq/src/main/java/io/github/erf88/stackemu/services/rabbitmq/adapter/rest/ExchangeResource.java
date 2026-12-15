package io.github.erf88.stackemu.services.rabbitmq.adapter.rest;

import io.github.erf88.stackemu.services.rabbitmq.application.ExchangeOperations;
import io.github.erf88.stackemu.services.rabbitmq.application.ManagementClient;
import io.github.erf88.stackemu.services.rabbitmq.application.Messages;
import io.github.erf88.stackemu.services.rabbitmq.domain.ExchangeDetails;
import io.github.erf88.stackemu.services.rabbitmq.domain.ExchangeSummary;
import io.github.erf88.stackemu.services.rabbitmq.domain.NewExchange;
import io.github.erf88.stackemu.services.rabbitmq.domain.OutgoingMessage;
import io.github.erf88.stackemu.services.rabbitmq.domain.PublishResult;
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

/** Exchanges in the RabbitMQ console; the default exchange is {@code amq.default}. */
@Path("/v1/services/rabbitmq/exchanges")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "RabbitMQ exchanges")
public class ExchangeResource {
  private final CurrentRabbit rabbit;

  public ExchangeResource(CurrentRabbit rabbit) {
    this.rabbit = rabbit;
  }

  @GET
  public List<ExchangeSummary> exchanges() {
    return ExchangeOperations.list(rabbit.client());
  }

  @POST
  @APIResponse(
      responseCode = "201",
      description = "Created",
      content = @Content(schema = @Schema(implementation = ExchangeDetails.class)))
  public Response create(NewExchange request, UriInfo uri) {
    RequestBodies.required(request);
    var exchange = ExchangeOperations.create(rabbit.client(), request);
    var location =
        URI.create(
            uri.getAbsolutePath().toString().replaceAll("/$", "")
                + "/"
                + ManagementClient.segment(exchange.summary().name()));
    return Response.created(location).entity(exchange).build();
  }

  @GET
  @Path("{name}")
  public ExchangeDetails exchange(@PathParam("name") String name) {
    return ExchangeOperations.get(rabbit.client(), name);
  }

  @DELETE
  @Path("{name}")
  @APIResponse(responseCode = "204", description = "No Content")
  @APIResponse(responseCode = "400", description = "Bad Request")
  public Response delete(@PathParam("name") String name) {
    ExchangeOperations.delete(rabbit.client(), name);
    return Response.noContent().build();
  }

  @POST
  @Path("{name}/publish")
  public PublishResult publish(@PathParam("name") String name, OutgoingMessage message) {
    RequestBodies.required(message);
    Messages.checkHeaders(message);
    return Messages.publish(rabbit.client(), name, message);
  }
}
