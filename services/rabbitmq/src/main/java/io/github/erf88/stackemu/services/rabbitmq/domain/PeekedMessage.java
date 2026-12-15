package io.github.erf88.stackemu.services.rabbitmq.domain;

import java.util.Map;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** A message read without consuming it; {@code properties} leaves out the headers. */
public record PeekedMessage(
    @Schema(required = true) String exchange,
    @Schema(required = true) String routingKey,
    @Schema(required = true) boolean redelivered,
    @Schema(required = true) Content payload,
    @Schema(required = true) long payloadBytes,
    @Schema(required = true) boolean truncated,
    @Schema(required = true) Map<String, Object> headers,
    @Schema(required = true) Map<String, Object> properties) {
  public PeekedMessage {
    headers = headers == null ? Map.of() : Map.copyOf(headers);
    properties = properties == null ? Map.of() : Map.copyOf(properties);
  }
}
