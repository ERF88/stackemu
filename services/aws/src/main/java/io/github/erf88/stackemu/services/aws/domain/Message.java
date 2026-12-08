package io.github.erf88.stackemu.services.aws.domain;

import java.util.Map;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** A message received from an SQS queue. */
public record Message(
    @Schema(required = true) String messageId,
    @Schema(required = true) String receiptHandle,
    @Schema(required = true) String body,
    @Schema(required = true) Map<String, String> attributes,
    @Schema(required = true) Map<String, MessageAttribute> messageAttributes) {
  public Message {
    attributes = attributes == null ? Map.of() : Map.copyOf(attributes);
    messageAttributes = messageAttributes == null ? Map.of() : Map.copyOf(messageAttributes);
  }
}
