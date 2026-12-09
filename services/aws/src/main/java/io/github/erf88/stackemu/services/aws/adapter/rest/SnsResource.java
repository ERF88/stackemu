package io.github.erf88.stackemu.services.aws.adapter.rest;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.aws.application.SnsOperations;
import io.github.erf88.stackemu.services.aws.domain.Publication;
import io.github.erf88.stackemu.services.aws.domain.Subscription;
import io.github.erf88.stackemu.services.aws.domain.Topic;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriInfo;
import java.util.List;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.parameters.Parameter;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

/** SNS in the AWS console. */
@Path("/v1/services/aws/sns")
@Produces(MediaType.APPLICATION_JSON)
@Tag(name = "AWS SNS")
public class SnsResource {
  private final CurrentAws aws;

  public SnsResource(CurrentAws aws) {
    this.aws = aws;
  }

  public record NewTopic(@Schema(required = true) String name) {}

  public record NewSubscription(@Schema(required = true) String queue) {}

  public record PublishedMessage(@Schema(required = true) String messageId) {}

  @GET
  @Path("topics")
  public List<Topic> topics() {
    return sns().topics();
  }

  @POST
  @Path("topics")
  @Consumes(MediaType.APPLICATION_JSON)
  @APIResponse(
      responseCode = "201",
      description = "Created",
      content = @Content(schema = @Schema(implementation = Topic.class)))
  public Response create(NewTopic request, UriInfo uri) {
    if (request == null || request.name() == null || request.name().isBlank()) {
      throw new StackEmuProblem("invalid-request", 400, "The topic name is required");
    }
    var topic = sns().create(request.name());
    return Response.created(uri.getAbsolutePathBuilder().path(topic.name()).build())
        .entity(topic)
        .build();
  }

  @DELETE
  @Path("topics/{name}")
  public void delete(@PathParam("name") String name) {
    sns().delete(name);
  }

  @GET
  @Path("topics/{name}/subscriptions")
  public List<Subscription> subscriptions(@PathParam("name") String name) {
    return sns().subscriptions(name);
  }

  @POST
  @Path("topics/{name}/subscriptions")
  @Consumes(MediaType.APPLICATION_JSON)
  @APIResponse(
      responseCode = "201",
      description = "Created",
      content = @Content(schema = @Schema(implementation = Subscription.class)))
  public Response subscribe(@PathParam("name") String name, NewSubscription request, UriInfo uri) {
    if (request == null || request.queue() == null || request.queue().isBlank()) {
      throw new StackEmuProblem("invalid-request", 400, "The queue name is required");
    }
    var subscription = sns().subscribeQueue(name, request.queue());
    var location =
        uri.getBaseUriBuilder()
            .path(SnsResource.class)
            .path("subscriptions")
            .queryParam("arn", "{arn}")
            .build(subscription.arn());
    return Response.created(location).entity(subscription).build();
  }

  @DELETE
  @Path("subscriptions")
  public void unsubscribe(@QueryParam("arn") @Parameter(required = true) String arn) {
    if (arn == null || arn.isBlank()) {
      throw new StackEmuProblem("invalid-request", 400, "The arn query parameter is required");
    }
    sns().unsubscribe(arn);
  }

  @POST
  @Path("topics/{name}/messages")
  @Consumes(MediaType.APPLICATION_JSON)
  public PublishedMessage publish(@PathParam("name") String name, Publication publication) {
    if (publication == null || publication.message() == null) {
      throw new StackEmuProblem("invalid-request", 400, "The message is required");
    }
    return new PublishedMessage(sns().publish(name, publication));
  }

  private SnsOperations sns() {
    var clients = aws.clients();
    return new SnsOperations(clients.sns(), clients.sqs());
  }
}
