package io.github.erf88.stackemu.services.kafka.application;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.erf88.stackemu.services.kafka.domain.KafkaSettings.TopicDecl;
import java.util.Map;
import org.junit.jupiter.api.Test;

class KafkaProvisionerTest {
  @Test
  void equalPartitionCountsAreNotAMismatchEvenAboveTheIntegerCache() {
    var topic = new TopicDecl("wide", 200, Map.of());

    assertThat(KafkaProvisioner.mismatch(topic, Integer.valueOf(200))).isEmpty();
    assertThat(KafkaProvisioner.mismatch(topic, Integer.valueOf(201))).isPresent();
  }
}
