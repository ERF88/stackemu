package io.github.erf88.stackemu.app.api;

import io.github.erf88.stackemu.core.event.PlatformEvent;
import io.github.erf88.stackemu.core.module.ModuleRegistry;
import io.smallrye.mutiny.Multi;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.sse.OutboundSseEvent;
import jakarta.ws.rs.sse.Sse;
import java.util.Map;

/**
 * Live platform events as Server-Sent Events: service-state, service-removed, image-pull, activity.
 */
@Path("/v1/events")
public class EventsResource {
  private final EventStream stream;
  private final ModuleRegistry modules;

  public EventsResource(EventStream stream, ModuleRegistry modules) {
    this.stream = stream;
    this.modules = modules;
  }

  @GET
  @Produces(MediaType.SERVER_SENT_EVENTS)
  public Multi<OutboundSseEvent> events(@Context Sse sse) {
    return stream.events().map(event -> toSse(sse, event));
  }

  private OutboundSseEvent toSse(Sse sse, PlatformEvent event) {
    var builder = sse.newEventBuilder().mediaType(MediaType.APPLICATION_JSON_TYPE);
    return switch (event) {
      case PlatformEvent.ServiceStateChanged(var state) ->
          builder.name("service-state").data(PlatformView.service(state, modules)).build();
      case PlatformEvent.ImagePullProgress(var service, var image, var percent) ->
          builder
              .name("image-pull")
              .data(Map.of("serviceId", service, "image", image, "percent", percent))
              .build();
      case PlatformEvent.ServiceRemoved(var service) ->
          builder.name("service-removed").data(Map.of("serviceId", service)).build();
      case PlatformEvent.ActivityRecorded(var activity) ->
          builder.name("activity").data(activity).build();
    };
  }
}
