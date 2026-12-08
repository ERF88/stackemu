package io.github.erf88.stackemu.app.api;

import io.github.erf88.stackemu.app.Platform;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

/** The platform overview and the reload action. */
@Path("/api/v1/platform")
@Produces(MediaType.APPLICATION_JSON)
public class PlatformResource {
  private final Platform platform;

  public PlatformResource(Platform platform) {
    this.platform = platform;
  }

  @GET
  public PlatformView view() {
    return platform.view();
  }

  /** Reads stackemu.yaml again and reconciles only what changed. */
  @POST
  @Path("reload")
  @Consumes(MediaType.APPLICATION_JSON)
  public Response reload() {
    return Response.accepted(platform.reload()).build();
  }
}
