package io.github.erf88.stackemu.services.kafka.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.catchThrowable;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.kafka.TestKafka;
import io.github.erf88.stackemu.services.kafka.adapter.rest.KafkaProblems;
import io.github.erf88.stackemu.services.kafka.domain.GroupSummary;
import io.github.erf88.stackemu.services.kafka.domain.NewTopic;
import io.github.erf88.stackemu.services.kafka.domain.OffsetReset;
import io.github.erf88.stackemu.services.kafka.domain.OutgoingRecord;
import io.github.erf88.stackemu.services.kafka.domain.PartitionOffset;
import io.github.erf88.stackemu.services.kafka.domain.TopicGroupLag;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.apache.kafka.clients.consumer.ConsumerConfig;
import org.apache.kafka.clients.consumer.KafkaConsumer;
import org.apache.kafka.clients.consumer.OffsetAndMetadata;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.serialization.ByteArrayDeserializer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.testcontainers.kafka.KafkaContainer;

@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class GroupOperationsIT {
  private static final long SEEDED_AT = System.currentTimeMillis() - 60_000;

  private static KafkaContainer container;
  private static KafkaClients kafka;
  private static TopicOperations topics;
  private static GroupOperations groups;

  @BeforeAll
  static void start() {
    container = TestKafka.start();
    kafka = KafkaClients.connect(TestKafka.bootstrap(container));
    topics = new TopicOperations(kafka);
    groups = new GroupOperations(kafka);
  }

  @AfterAll
  static void stop() {
    kafka.close();
    container.stop();
  }

  @Test
  void groupsShowStateMembersAndLag() {
    seed("invoices-a", "billing-a");

    var summary = summaryOf("billing-a");
    assertThat(summary.state()).isEqualTo("Empty");
    assertThat(summary.members()).isZero();
    assertThat(summary.lag()).isEqualTo(3);
    assertThat(groups.group("billing-a").offsets())
        .containsExactly(new PartitionOffset("invoices-a", 0, 2, 5, 3));
  }

  @Test
  void topicDetailsListTheGroupsReadingIt() {
    seed("invoices-b", "billing-b");

    assertThat(topics.topic("invoices-b").groups())
        .containsExactly(new TopicGroupLag("billing-b", 3));
  }

  @Test
  void resetToEarliestAndLatest() {
    seed("invoices-c", "billing-c");

    var earliest = groups.reset("billing-c", new OffsetReset("invoices-c", "earliest", null));
    assertThat(earliest.offsets()).containsExactly(new PartitionOffset("invoices-c", 0, 0, 5, 5));

    var latest = groups.reset("billing-c", new OffsetReset("invoices-c", "latest", null));
    assertThat(latest.offsets()).containsExactly(new PartitionOffset("invoices-c", 0, 5, 5, 0));
  }

  @Test
  void resetToATimestamp() {
    seed("invoices-d", "billing-d");

    var future = System.currentTimeMillis() + 60_000;
    var details = groups.reset("billing-d", new OffsetReset("invoices-d", "timestamp", future));

    assertThat(details.offsets()).containsExactly(new PartitionOffset("invoices-d", 0, 5, 5, 0));
  }

  @Test
  void resetToATimestampInTheMiddleOfTheTopic() {
    seed("invoices-f", "billing-f");

    var details =
        groups.reset("billing-f", new OffsetReset("invoices-f", "timestamp", SEEDED_AT + 2_500));

    assertThat(details.offsets()).containsExactly(new PartitionOffset("invoices-f", 0, 3, 5, 2));
  }

  @Test
  void resetRejectsBadRequestsBeforeCallingKafka() {
    assertInvalid(new OffsetReset(" ", "earliest", null), "The topic is required");
    assertInvalid(new OffsetReset("t", "middle", null), "to must be earliest, latest or timestamp");
    assertInvalid(new OffsetReset("t", "timestamp", null), "A timestamp reset needs a timestamp");
  }

  private static void assertInvalid(OffsetReset reset, String detail) {
    assertThat(catchThrowable(() -> groups.reset("any", reset)))
        .isInstanceOfSatisfying(
            StackEmuProblem.class,
            problem -> {
              assertThat(problem.kind()).isEqualTo("invalid-request");
              assertThat(problem.status()).isEqualTo(400);
              assertThat(problem).hasMessage(detail);
            });
  }

  @Test
  void anUnknownGroupIsNotFound() {
    var problems = new KafkaProblems();

    assertThat(problems.translate(catchThrowable(() -> groups.group("nobody"))))
        .hasValueSatisfying(problem -> assertThat(problem.status()).isEqualTo(404));
    assertThat(
            problems.translate(
                catchThrowable(
                    () -> groups.reset("nobody", new OffsetReset("t", "earliest", null)))))
        .hasValueSatisfying(problem -> assertThat(problem.status()).isEqualTo(404));
  }

  @Test
  void resetRefusedWhileTheGroupHasMembers() {
    topics.create(new NewTopic("invoices-e", 1, null));
    topics.produce("invoices-e", new OutgoingRecord("k", "v", null, null));
    try (var consumer = consumer("billing-e")) {
      consumer.subscribe(List.of("invoices-e"));
      await(() -> consumer.poll(Duration.ofMillis(200)).count() > 0);

      assertThatThrownBy(
              () -> groups.reset("billing-e", new OffsetReset("invoices-e", "earliest", null)))
          .isInstanceOf(StackEmuProblem.class)
          .hasMessage("Stop the group's consumers before resetting its offsets")
          .satisfies(e -> assertThat(((StackEmuProblem) e).status()).isEqualTo(409));
    }
  }

  /**
   * Produces 5 records to a new topic, one a second from {@code SEEDED_AT}, and commits 2 of them
   * for a group that then leaves.
   */
  private static void seed(String topic, String group) {
    topics.create(new NewTopic(topic, 1, null));
    for (var i = 0; i < 5; i++) {
      Futures.get(
          kafka
              .producer()
              .send(new ProducerRecord<>(topic, 0, SEEDED_AT + i * 1_000L, null, bytes("v" + i))));
    }
    try (var consumer = consumer(group)) {
      consumer.subscribe(List.of(topic));
      await(() -> consumer.poll(Duration.ofMillis(200)).count() > 0);
      consumer.commitSync(Map.of(new TopicPartition(topic, 0), new OffsetAndMetadata(2)));
    }
    await(() -> summaryOf(group) != null && summaryOf(group).state().equals("Empty"));
  }

  private static GroupSummary summaryOf(String group) {
    return groups.groups().stream().filter(g -> g.group().equals(group)).findFirst().orElse(null);
  }

  private static KafkaConsumer<byte[], byte[]> consumer(String group) {
    return new KafkaConsumer<>(
        Map.of(
            ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG,
            kafka.bootstrap(),
            ConsumerConfig.GROUP_ID_CONFIG,
            group,
            ConsumerConfig.ENABLE_AUTO_COMMIT_CONFIG,
            false,
            ConsumerConfig.AUTO_OFFSET_RESET_CONFIG,
            "earliest",
            ConsumerConfig.KEY_DESERIALIZER_CLASS_CONFIG,
            ByteArrayDeserializer.class,
            ConsumerConfig.VALUE_DESERIALIZER_CLASS_CONFIG,
            ByteArrayDeserializer.class));
  }

  private static void await(java.util.function.BooleanSupplier condition) {
    var deadline = System.nanoTime() + Duration.ofSeconds(15).toNanos();
    while (!condition.getAsBoolean()) {
      if (System.nanoTime() > deadline) throw new AssertionError("condition not met in time");
      try {
        Thread.sleep(100);
      } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
        throw new AssertionError(e);
      }
    }
  }

  private static byte[] bytes(String text) {
    return text.getBytes(StandardCharsets.UTF_8);
  }
}
