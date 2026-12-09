package io.github.erf88.stackemu.services.kafka.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.kafka.TestKafka;
import io.github.erf88.stackemu.services.kafka.domain.NewTopic;
import io.github.erf88.stackemu.services.kafka.domain.OutgoingRecord;
import io.github.erf88.stackemu.services.kafka.domain.PartitionInfo;
import io.github.erf88.stackemu.services.kafka.domain.RecordHeader;
import io.github.erf88.stackemu.services.kafka.domain.TopicSummary;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.testcontainers.kafka.KafkaContainer;

@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class TopicOperationsIT {
  private static KafkaContainer container;
  private static KafkaClients kafka;
  private static TopicOperations topics;

  @BeforeAll
  static void start() {
    container = TestKafka.start();
    kafka = KafkaClients.connect(TestKafka.bootstrap(container));
    topics = new TopicOperations(kafka);
  }

  @AfterAll
  static void stop() {
    kafka.close();
    container.stop();
  }

  @Test
  void createListDescribeAndDelete() {
    topics.create(new NewTopic("t1", 3, 60_000L));

    assertThat(topics.topics()).contains(new TopicSummary("t1", 3, 0));
    var retention =
        topics.topic("t1").config().stream()
            .filter(entry -> entry.name().equals("retention.ms"))
            .findFirst()
            .orElseThrow();
    assertThat(retention.value()).isEqualTo("60000");
    assertThat(retention.editable()).isTrue();
    assertThat(retention.isDefault()).isFalse();

    topics.delete("t1");

    assertThat(topics.topics()).noneMatch(topic -> topic.name().equals("t1"));
  }

  @Test
  void produceGoesToTheChosenPartitionAndCounts() {
    topics.create(new NewTopic("produced", 3, null));
    var record = new OutgoingRecord("k", "v", List.of(new RecordHeader("trace", "abc")), 2);

    var sent =
        List.of(
            topics.produce("produced", record),
            topics.produce("produced", record),
            topics.produce("produced", record));

    assertThat(sent).extracting("partition").containsOnly(2);
    assertThat(sent).extracting("offset").containsExactly(0L, 1L, 2L);
    assertThat(topics.topic("produced").partitions())
        .filteredOn(partition -> partition.partition() == 2)
        .extracting(PartitionInfo::endOffset)
        .containsExactly(3L);
    assertThat(topics.topics()).contains(new TopicSummary("produced", 3, 3));
    assertThatThrownBy(() -> topics.produce("produced", new OutgoingRecord("k", "v", null, 3)))
        .isInstanceOf(StackEmuProblem.class)
        .hasMessageContaining("partition 3 does not exist; produced has 3");
  }

  @Test
  void configureChangesOnlyEditableKeys() {
    topics.create(new NewTopic("configured", 1, null));

    var details = topics.configure("configured", Map.of("retention.ms", "1000"));

    assertThat(details.config())
        .anyMatch(entry -> entry.name().equals("retention.ms") && entry.value().equals("1000"));
    assertThatThrownBy(() -> topics.configure("configured", Map.of("segment.bytes", "1")))
        .isInstanceOf(StackEmuProblem.class)
        .satisfies(e -> assertThat(((StackEmuProblem) e).status()).isEqualTo(400));
  }
}
