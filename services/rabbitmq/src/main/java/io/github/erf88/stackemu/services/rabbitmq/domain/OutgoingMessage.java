package io.github.erf88.stackemu.services.rabbitmq.domain;

import java.util.Map;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** A message to publish; the payload is UTF-8 text. */
@Schema(name = "RabbitOutgoingMessage")
public record OutgoingMessage(
    String routingKey, String payload, Map<String, String> headers, MessageProperties properties) {
  public OutgoingMessage {
    routingKey = routingKey == null ? "" : routingKey;
    payload = payload == null ? "" : payload;
    headers = Maps.copy(headers);
    properties =
        properties == null
            ? new MessageProperties(null, null, null, null, null, null, null, null, null)
            : properties;
  }
}
