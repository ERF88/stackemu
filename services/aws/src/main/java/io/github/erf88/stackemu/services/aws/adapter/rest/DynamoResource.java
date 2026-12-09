package io.github.erf88.stackemu.services.aws.adapter.rest;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.aws.application.DynamoOperations;
import io.github.erf88.stackemu.services.aws.application.ItemJson;
import io.github.erf88.stackemu.services.aws.application.ItemPage;
import io.github.erf88.stackemu.services.aws.domain.KeyAttribute;
import io.github.erf88.stackemu.services.aws.domain.Table;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriInfo;
import java.util.List;
import org.eclipse.microprofile.openapi.annotations.enums.SchemaType;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.parameters.Parameter;
import org.eclipse.microprofile.openapi.annotations.parameters.RequestBody;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

/**
 * DynamoDB in the AWS console. Items and keys are parsed with {@link ItemJson#MAPPER} from the raw
 * text, so numbers keep their exact digits.
 */
@Path("/v1/services/aws/dynamodb")
@Produces(MediaType.APPLICATION_JSON)
@Tag(name = "AWS DynamoDB")
public class DynamoResource {
  private static final int MAX_LIMIT = 100;

  private final CurrentAws aws;

  public DynamoResource(CurrentAws aws) {
    this.aws = aws;
  }

  public record NewTable(
      @Schema(required = true) String name,
      @Schema(required = true) KeyAttribute partitionKey,
      KeyAttribute sortKey) {}

  @GET
  @Path("tables")
  public List<Table> tables() {
    return dynamo().tables();
  }

  @POST
  @Path("tables")
  @Consumes(MediaType.APPLICATION_JSON)
  @APIResponse(
      responseCode = "201",
      description = "Created",
      content = @Content(schema = @Schema(implementation = Table.class)))
  public Response create(NewTable request, UriInfo uri) {
    if (request == null || request.name() == null || request.name().isBlank()) {
      throw new StackEmuProblem("invalid-request", 400, "The table name is required");
    }
    requireKey(request.partitionKey(), "partition key");
    if (request.sortKey() != null) {
      requireKey(request.sortKey(), "sort key");
    }
    var table = dynamo().create(request.name(), request.partitionKey(), request.sortKey());
    return Response.created(uri.getAbsolutePathBuilder().path(table.name()).build())
        .entity(table)
        .build();
  }

  @GET
  @Path("tables/{name}")
  public Table table(@PathParam("name") String name) {
    return dynamo().table(name);
  }

  @DELETE
  @Path("tables/{name}")
  public void delete(@PathParam("name") String name) {
    dynamo().delete(name);
  }

  @GET
  @Path("tables/{name}/items")
  public ItemPage items(
      @PathParam("name") String name,
      @QueryParam("limit")
          @DefaultValue("50")
          @Parameter(schema = @Schema(type = SchemaType.INTEGER, minimum = "1", maximum = "100"))
          String limit,
      @QueryParam("cursor") String cursor) {
    return dynamo().scan(name, limit(limit), cursor);
  }

  /** Parsed here rather than by JAX-RS, whose failed conversion would be a 404. */
  private static int limit(String text) {
    try {
      var limit = Integer.parseInt(text.strip());
      if (limit >= 1 && limit <= MAX_LIMIT) return limit;
    } catch (NumberFormatException e) {
      // falls through to the same refusal as an out-of-range limit
    }
    throw new StackEmuProblem(
        "invalid-request", 400, "The limit must be a number between 1 and " + MAX_LIMIT);
  }

  /** Stores the tagged-JSON item, replacing any item with the same key. */
  @PUT
  @Path("tables/{name}/items")
  @Consumes(MediaType.APPLICATION_JSON)
  @APIResponse(responseCode = "204", description = "No Content")
  @RequestBody(required = true, content = @Content(schema = @Schema(type = SchemaType.OBJECT)))
  public void put(@PathParam("name") String name, String body) {
    dynamo().put(name, parse(body, "The request body"));
  }

  @DELETE
  @Path("tables/{name}/items")
  public void deleteItem(
      @PathParam("name") String name,
      @QueryParam("key") @Parameter(required = true, description = "The item's key as JSON text")
          String key) {
    dynamo().deleteItem(name, parse(key, "The key query parameter"));
  }

  private static JsonNode parse(String text, String what) {
    if (text == null || text.isBlank()) {
      throw new StackEmuProblem("invalid-request", 400, what + " is required");
    }
    try {
      return ItemJson.MAPPER.readTree(text);
    } catch (JsonProcessingException e) {
      throw new StackEmuProblem("invalid-request", 400, what + " is not valid JSON");
    }
  }

  private static void requireKey(KeyAttribute key, String role) {
    if (key == null || key.name() == null || key.name().isBlank()) {
      throw new StackEmuProblem("invalid-request", 400, "The " + role + " name is required");
    }
    if (key.type() == null || !List.of("S", "N", "B").contains(key.type())) {
      throw new StackEmuProblem("invalid-request", 400, "The " + role + " type must be S, N or B");
    }
  }

  private DynamoOperations dynamo() {
    return new DynamoOperations(aws.clients().dynamo());
  }
}
