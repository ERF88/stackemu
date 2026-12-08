package io.github.erf88.stackemu.services.aws.domain;

import java.util.Map;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** An SQS queue with its message counts; {@code deadLetter} is null when it has none. */
public record Queue(
    @Schema(required = true) String name,
    @Schema(required = true) String url,
    @Schema(required = true) boolean fifo,
    @Schema(required = true) long messages,
    @Schema(required = true) long inFlight,
    @Schema(required = true) long delayed,
    DeadLetterTarget deadLetter,
    @Schema(required = true) Map<String, String> attributes) {
  public Queue {
    attributes = attributes == null ? Map.of() : Map.copyOf(attributes);
  }

  public static boolean isFifo(String name) {
    return name.endsWith(".fifo");
  }
}
