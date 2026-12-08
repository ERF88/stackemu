package io.github.erf88.stackemu.services.aws.domain;

import java.util.Map;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** A message to send to an SQS queue; group and deduplication ids apply to FIFO queues. */
public record OutgoingMessage(
    @Schema(required = true) String body,
    @Schema(required = true) Map<String, MessageAttribute> attributes,
    String groupId,
    String deduplicationId,
    Integer delaySeconds) {
  public OutgoingMessage {
    attributes = attributes == null ? Map.of() : Map.copyOf(attributes);
  }
}
