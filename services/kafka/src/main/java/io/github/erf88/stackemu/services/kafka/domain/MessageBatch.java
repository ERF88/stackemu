package io.github.erf88.stackemu.services.kafka.domain;

import java.util.List;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

public record MessageBatch(
    @Schema(required = true) List<KafkaMessage> messages, @Schema(required = true) long omitted) {
  public MessageBatch {
    messages = messages == null ? List.of() : List.copyOf(messages);
  }
}
