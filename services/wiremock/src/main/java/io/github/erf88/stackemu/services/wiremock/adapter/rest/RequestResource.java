package io.github.erf88.stackemu.services.wiremock.adapter.rest;

import io.github.erf88.stackemu.services.wiremock.application.Journal;
import io.github.erf88.stackemu.services.wiremock.domain.RequestDetails;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

/** One request in the journal, and clearing it. */
@Path("/v1/services/wiremock/requests")
@Produces(MediaType.APPLICATION_JSON)
@Tag(name = "WireMock requests")
public class RequestResource {
  private final CurrentWireMock wiremock;

  public RequestResource(CurrentWireMock wiremock) {
    this.wiremock = wiremock;
  }

  @GET
  @Path("{id}")
  public RequestDetails request(@PathParam("id") String id) {
    return Journal.get(wiremock.client(), id);
  }

  @DELETE
  @APIResponse(responseCode = "204", description = "No Content")
  public Response clear() {
    Journal.clear(wiremock.client());
    return Response.noContent().build();
  }
}
