package io.github.erf88.stackemu.services.kafka.domain;

import java.time.Instant;
import java.util.List;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** A record read from a topic; a null value is a tombstone. */
public record KafkaMessage(
    @Schema(required = true) int partition,
    @Schema(required = true) long offset,
    @Schema(required = true) Instant timestamp,
    Content key,
    Content value,
    @Schema(required = true) List<Header> headers) {
  public KafkaMessage {
    headers = headers == null ? List.of() : List.copyOf(headers);
  }
}
