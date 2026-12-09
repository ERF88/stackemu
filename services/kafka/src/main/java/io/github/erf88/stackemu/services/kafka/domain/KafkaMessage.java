package io.github.erf88.stackemu.services.kafka.domain;

import java.time.Instant;
import java.util.List;

/** A record read from a topic; a null value is a tombstone. */
public record KafkaMessage(
    int partition,
    long offset,
    Instant timestamp,
    Content key,
    Content value,
    List<Header> headers) {
  public KafkaMessage {
    headers = headers == null ? List.of() : List.copyOf(headers);
  }
}
