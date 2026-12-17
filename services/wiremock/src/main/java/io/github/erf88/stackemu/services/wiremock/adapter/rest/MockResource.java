package io.github.erf88.stackemu.services.wiremock.adapter.rest;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import java.util.List;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

/** Mocks in the WireMock console. */
@Path("/v1/services/wiremock/mocks")
@Produces(MediaType.APPLICATION_JSON)
@Tag(name = "WireMock mocks")
public class MockResource {
  private final CurrentWireMock wiremock;

  public MockResource(CurrentWireMock wiremock) {
    this.wiremock = wiremock;
  }

  @GET
  public List<JsonNode> list() {
    wiremock.client();
    return List.of();
  }
}
