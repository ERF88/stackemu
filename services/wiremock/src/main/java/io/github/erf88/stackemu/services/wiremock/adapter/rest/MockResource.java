package io.github.erf88.stackemu.services.wiremock.adapter.rest;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.wiremock.application.AdminClient;
import io.github.erf88.stackemu.services.wiremock.application.MockOperations;
import io.github.erf88.stackemu.services.wiremock.domain.MockSummary;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriInfo;
import java.net.URI;
import java.util.List;
import org.eclipse.microprofile.openapi.annotations.enums.SchemaType;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.parameters.RequestBody;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

/** Mocks in the WireMock console. A mapping is WireMock's own JSON, typed as a free-form object. */
@Path("/v1/services/wiremock/mocks")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Tag(name = "WireMock mocks")
public class MockResource {
  private static final String MAPPING = "A WireMock stub mapping";

  private final CurrentWireMock wiremock;

  public MockResource(CurrentWireMock wiremock) {
    this.wiremock = wiremock;
  }

  @GET
  public List<MockSummary> list() {
    return MockOperations.list(wiremock.client());
  }

  @POST
  @RequestBody(
      content =
          @Content(
              schema = @Schema(type = SchemaType.OBJECT, additionalProperties = Schema.True.class)),
      description = MAPPING)
  @APIResponse(
      responseCode = "201",
      description = "The mapping as stored",
      content =
          @Content(
              schema = @Schema(type = SchemaType.OBJECT, additionalProperties = Schema.True.class)))
  public Response create(JsonNode mapping, UriInfo uri) {
    var body = object(mapping);
    var created = MockOperations.create(wiremock.client(), body);
    var location =
        URI.create(
            uri.getAbsolutePath().toString().replaceAll("/$", "")
                + "/"
                + AdminClient.segment(created.path("id").asText()));
    return Response.created(location).entity(created).build();
  }

  @GET
  @Path("export")
  @APIResponse(
      responseCode = "200",
      description = "Every mock, ready to import into any WireMock",
      content =
          @Content(
              schema = @Schema(type = SchemaType.OBJECT, additionalProperties = Schema.True.class)))
  public Response export() {
    return Response.ok(MockOperations.export(wiremock.client()))
        .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"wiremock-mappings.json\"")
        .build();
  }

  @GET
  @Path("{id}")
  @APIResponse(
      responseCode = "200",
      description = MAPPING,
      content =
          @Content(
              schema = @Schema(type = SchemaType.OBJECT, additionalProperties = Schema.True.class)))
  public ObjectNode mock(@PathParam("id") String id) {
    return MockOperations.get(wiremock.client(), id);
  }

  @PUT
  @Path("{id}")
  @RequestBody(
      content =
          @Content(
              schema = @Schema(type = SchemaType.OBJECT, additionalProperties = Schema.True.class)),
      description = MAPPING)
  @APIResponse(
      responseCode = "200",
      description = "The mapping as stored",
      content =
          @Content(
              schema = @Schema(type = SchemaType.OBJECT, additionalProperties = Schema.True.class)))
  public ObjectNode update(@PathParam("id") String id, JsonNode mapping) {
    var body = object(mapping);
    return MockOperations.update(wiremock.client(), id, body);
  }

  @DELETE
  @Path("{id}")
  @APIResponse(responseCode = "204", description = "No Content")
  public Response delete(@PathParam("id") String id) {
    MockOperations.delete(wiremock.client(), id);
    return Response.noContent().build();
  }

  private static ObjectNode object(JsonNode body) {
    if (body instanceof ObjectNode mapping) return mapping;
    throw new StackEmuProblem("invalid-request", 400, "A mock must be a JSON object");
  }
}
