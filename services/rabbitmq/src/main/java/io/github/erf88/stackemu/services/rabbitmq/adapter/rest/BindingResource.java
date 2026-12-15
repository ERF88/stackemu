package io.github.erf88.stackemu.services.rabbitmq.adapter.rest;

import io.github.erf88.stackemu.services.rabbitmq.application.ExchangeOperations;
import io.github.erf88.stackemu.services.rabbitmq.domain.BindingInfo;
import io.github.erf88.stackemu.services.rabbitmq.domain.NewBinding;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

/** Bindings between exchanges and queues in the RabbitMQ console. */
@Path("/v1/services/rabbitmq/bindings")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "RabbitMQ bindings")
public class BindingResource {
  private final CurrentRabbit rabbit;

  public BindingResource(CurrentRabbit rabbit) {
    this.rabbit = rabbit;
  }

  @POST
  @APIResponse(
      responseCode = "201",
      description = "Created",
      content = @Content(schema = @Schema(implementation = BindingInfo.class)))
  public Response bind(NewBinding request) {
    RequestBodies.required(request);
    var binding = ExchangeOperations.bind(rabbit.client(), request);
    return Response.status(Response.Status.CREATED).entity(binding).build();
  }

  @DELETE
  @APIResponse(responseCode = "204", description = "No Content")
  public Response unbind(
      @QueryParam("exchange") String exchange,
      @QueryParam("queue") String queue,
      @QueryParam("propertiesKey") String propertiesKey) {
    ExchangeOperations.unbind(rabbit.client(), exchange, queue, propertiesKey);
    return Response.noContent().build();
  }
}
