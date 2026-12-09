package io.github.erf88.stackemu.services.kafka.domain;

import java.util.List;

public record MessageBatch(List<KafkaMessage> messages, long omitted) {
  public MessageBatch {
    messages = messages == null ? List.of() : List.copyOf(messages);
  }
}
