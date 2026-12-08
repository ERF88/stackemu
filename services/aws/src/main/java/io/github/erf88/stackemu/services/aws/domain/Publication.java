package io.github.erf88.stackemu.services.aws.domain;

import java.util.Map;

/**
 * A message to publish to an SNS topic; {@code structured} means {@code message} is JSON with one
 * body per protocol.
 */
public record Publication(
    String message,
    String subject,
    boolean structured,
    Map<String, MessageAttribute> attributes,
    String groupId,
    String deduplicationId) {
  public Publication {
    attributes = attributes == null ? Map.of() : Map.copyOf(attributes);
  }
}
