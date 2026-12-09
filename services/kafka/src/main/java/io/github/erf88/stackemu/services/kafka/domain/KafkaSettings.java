package io.github.erf88.stackemu.services.kafka.domain;

import java.util.List;
import java.util.Map;

/** The {@code services.kafka} section of stackemu.yaml. */
public record KafkaSettings(List<TopicDecl> topics) {
  public KafkaSettings {
    topics = topics == null ? List.of() : List.copyOf(topics);
  }

  public record TopicDecl(String name, Integer partitions, Map<String, String> config) {
    public TopicDecl {
      partitions = partitions == null ? 1 : partitions;
      config = config == null ? Map.of() : Map.copyOf(config);
    }
  }
}
