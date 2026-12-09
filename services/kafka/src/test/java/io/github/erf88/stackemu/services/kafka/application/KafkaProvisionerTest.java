package io.github.erf88.stackemu.services.kafka.application;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.erf88.stackemu.services.kafka.domain.KafkaSettings.TopicDecl;
import java.util.Map;
import org.junit.jupiter.api.Test;

class KafkaProvisionerTest {
  @Test
  void equalPartitionCountsAreNotAMismatch() {
    assertThat(KafkaProvisioner.mismatch(new TopicDecl("wide", 200, Map.of()), 200)).isEmpty();
  }

  @Test
  void moreDeclaredPartitionsThanActualAreReportedWithoutTheDeleteHint() {
    assertThat(KafkaProvisioner.mismatch(new TopicDecl("orders", 6, Map.of()), 2))
        .hasValue("orders: has 2 partitions, stackemu.yaml declares 6");
  }
}
