package io.github.erf88.stackemu.services.aws.domain;

import java.util.Map;

/** A message received from an SQS queue. */
public record Message(
    String messageId,
    String receiptHandle,
    String body,
    Map<String, String> attributes,
    Map<String, MessageAttribute> messageAttributes) {
  public Message {
    attributes = attributes == null ? Map.of() : Map.copyOf(attributes);
    messageAttributes = messageAttributes == null ? Map.of() : Map.copyOf(messageAttributes);
  }
}
