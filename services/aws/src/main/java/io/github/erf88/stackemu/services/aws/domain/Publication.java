package io.github.erf88.stackemu.services.aws.domain;

import java.util.Map;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/**
 * A message to publish to an SNS topic; {@code structured} means {@code message} is JSON with one
 * body per protocol. {@code subject}, {@code groupId} and {@code deduplicationId} are optional.
 */
public record Publication(
    @Schema(required = true) String message,
    String subject,
    @Schema(required = true) boolean structured,
    @Schema(required = true) Map<String, MessageAttribute> attributes,
    String groupId,
    String deduplicationId) {
  public Publication {
    attributes = attributes == null ? Map.of() : Map.copyOf(attributes);
  }
}
