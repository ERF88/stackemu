package io.github.erf88.stackemu.services.kafka.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.github.erf88.stackemu.services.kafka.TestKafka;
import io.github.erf88.stackemu.services.kafka.domain.Content;
import io.github.erf88.stackemu.services.kafka.domain.Header;
import io.github.erf88.stackemu.services.kafka.domain.KafkaMessage;
import io.github.erf88.stackemu.services.kafka.domain.NewTopic;
import io.github.erf88.stackemu.services.kafka.domain.OutgoingRecord;
import io.github.erf88.stackemu.services.kafka.domain.RecordHeader;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import org.apache.kafka.common.errors.UnknownTopicOrPartitionException;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.testcontainers.kafka.KafkaContainer;

@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class MessageTailIT {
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
  void seesRecordsProducedAfterItOpened() {
    topics.create(new NewTopic("tailed", 2, null));
    topics.produce("tailed", new OutgoingRecord("before", "old", null, 0));

    try (var tail =
        new MessageTail(kafka.newReader(), "tailed", new TailStart.Latest(), null, null)) {
      for (var i = 0; i < 5; i++) {
        topics.produce(
            "tailed",
            new OutgoingRecord("k" + i, "v" + i, List.of(new RecordHeader("n", "" + i)), i % 2));
      }

      var seen = new ArrayList<KafkaMessage>();
      var deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
      while (seen.size() < 5 && System.nanoTime() < deadline) seen.addAll(tail.next().messages());

      assertThat(seen)
          .extracting(message -> message.key().text())
          .containsExactlyInAnyOrder("k0", "k1", "k2", "k3", "k4");
      assertThat(seen)
          .allSatisfy(
              message ->
                  assertThat(message.headers())
                      .containsExactly(
                          new Header("n", new Content(message.key().text().substring(1), false))));
    }
  }

  @Test
  void nullKeyValueAndHeaderValueReadBackAsNull() {
    topics.create(new NewTopic("tombstones", 1, null));
    topics.produce(
        "tombstones",
        new OutgoingRecord(null, null, List.of(new RecordHeader("gone", null)), null));

    try (var tail =
        new MessageTail(kafka.newReader(), "tombstones", new TailStart.Earliest(), null, null)) {
      var seen = new ArrayList<KafkaMessage>();
      var deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
      while (seen.isEmpty() && System.nanoTime() < deadline) seen.addAll(tail.next().messages());

      assertThat(seen)
          .singleElement()
          .satisfies(
              message -> {
                assertThat(message.key()).isNull();
                assertThat(message.value()).isNull();
                assertThat(message.headers()).containsExactly(new Header("gone", null));
              });
    }
  }

  @Test
  void anUnknownTopicIsNotFoundAndNotCreated() {
    assertThatThrownBy(
            () ->
                new MessageTail(
                    kafka.newReader(), "never-made", new TailStart.Latest(), null, null))
        .isInstanceOf(UnknownTopicOrPartitionException.class);
    assertThat(topics.topics()).noneMatch(topic -> topic.name().equals("never-made"));
  }
}
