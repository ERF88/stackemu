package io.github.erf88.stackemu.services.aws.adapter.rest;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.aws.application.SqsOperations;
import io.github.erf88.stackemu.services.aws.domain.Message;
import io.github.erf88.stackemu.services.aws.domain.OutgoingMessage;
import io.github.erf88.stackemu.services.aws.domain.Queue;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.PATCH;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriInfo;
import java.util.List;
import java.util.Map;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.parameters.Parameter;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

/** SQS in the AWS console. */
@Path("/v1/services/aws/sqs")
@Produces(MediaType.APPLICATION_JSON)
@Tag(name = "AWS SQS")
public class SqsResource {
  private final CurrentAws aws;

  public SqsResource(CurrentAws aws) {
    this.aws = aws;
  }

  public record NewQueue(@Schema(required = true) String name, Map<String, String> attributes) {}

  public record QueueChanges(@Schema(required = true) Map<String, String> attributes) {}

  public record ReceiveRequest(
      @Schema(required = true) int max, @Schema(required = true) int visibilityTimeout) {}

  public record SentMessage(@Schema(required = true) String messageId) {}

  @GET
  @Path("queues")
  public List<Queue> queues() {
    return sqs().queues();
  }

  @POST
  @Path("queues")
  @Consumes(MediaType.APPLICATION_JSON)
  @APIResponse(
      responseCode = "201",
      description = "Created",
      content = @Content(schema = @Schema(implementation = Queue.class)))
  public Response create(NewQueue request, UriInfo uri) {
    if (request == null || request.name() == null || request.name().isBlank()) {
      throw new StackEmuProblem("invalid-request", 400, "The queue name is required");
    }
    var queue = sqs().create(request.name(), request.attributes());
    return Response.created(uri.getAbsolutePathBuilder().path(queue.name()).build())
        .entity(queue)
        .build();
  }

  @GET
  @Path("queues/{name}")
  public Queue queue(@PathParam("name") String name) {
    return sqs().queue(name);
  }

  @PATCH
  @Path("queues/{name}")
  @Consumes(MediaType.APPLICATION_JSON)
  public Queue configure(@PathParam("name") String name, QueueChanges request) {
    if (request == null || request.attributes() == null) {
      throw new StackEmuProblem("invalid-request", 400, "The attributes to change are required");
    }
    return sqs().configure(name, request.attributes());
  }

  @POST
  @Path("queues/{name}/purge")
  @APIResponse(responseCode = "204", description = "No Content")
  public void purge(@PathParam("name") String name) {
    sqs().purge(name);
  }

  @DELETE
  @Path("queues/{name}")
  public void delete(@PathParam("name") String name) {
    sqs().delete(name);
  }

  @POST
  @Path("queues/{name}/messages")
  @Consumes(MediaType.APPLICATION_JSON)
  public SentMessage send(@PathParam("name") String name, OutgoingMessage message) {
    if (message == null || message.body() == null) {
      throw new StackEmuProblem("invalid-request", 400, "The message body is required");
    }
    return new SentMessage(sqs().send(name, message));
  }

  @POST
  @Path("queues/{name}/messages/receive")
  @Consumes(MediaType.APPLICATION_JSON)
  public List<Message> receive(@PathParam("name") String name, ReceiveRequest request) {
    if (request == null) {
      throw new StackEmuProblem("invalid-request", 400, "max and visibilityTimeout are required");
    }
    return sqs().receive(name, request.max(), request.visibilityTimeout());
  }

  @DELETE
  @Path("queues/{name}/messages")
  public void deleteMessage(
      @PathParam("name") String name,
      @QueryParam("receiptHandle") @Parameter(required = true) String receiptHandle) {
    if (receiptHandle == null || receiptHandle.isEmpty()) {
      throw new StackEmuProblem(
          "invalid-request", 400, "The receiptHandle query parameter is required");
    }
    sqs().deleteMessage(name, receiptHandle);
  }

  private SqsOperations sqs() {
    return new SqsOperations(aws.clients().sqs());
  }
}
