package io.github.erf88.stackemu.services.rabbitmq.domain;

import java.util.List;
import java.util.Map;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

public record QueueDetails(
    @Schema(required = true) QueueSummary summary,
    @Schema(required = true) Map<String, Object> arguments,
    @Schema(required = true) List<BindingInfo> bindings) {
  public QueueDetails {
    arguments = arguments == null ? Map.of() : Map.copyOf(arguments);
    bindings = bindings == null ? List.of() : List.copyOf(bindings);
  }
}
