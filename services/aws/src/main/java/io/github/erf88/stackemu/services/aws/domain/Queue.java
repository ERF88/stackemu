package io.github.erf88.stackemu.services.aws.domain;

import java.util.Map;

/** An SQS queue with its message counts; {@code deadLetter} is null when it has none. */
public record Queue(
    String name,
    String url,
    boolean fifo,
    long messages,
    long inFlight,
    long delayed,
    DeadLetterTarget deadLetter,
    Map<String, String> attributes) {
  public Queue {
    attributes = attributes == null ? Map.of() : Map.copyOf(attributes);
  }

  public static boolean isFifo(String name) {
    return name.endsWith(".fifo");
  }
}
