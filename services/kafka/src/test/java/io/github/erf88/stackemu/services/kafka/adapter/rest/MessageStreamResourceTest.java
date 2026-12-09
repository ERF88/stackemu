package io.github.erf88.stackemu.services.kafka.adapter.rest;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.erf88.stackemu.services.kafka.application.MessageTail;
import io.github.erf88.stackemu.services.kafka.application.TailStart;
import io.smallrye.mutiny.helpers.test.AssertSubscriber;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.apache.kafka.clients.consumer.MockConsumer;
import org.apache.kafka.common.PartitionInfo;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.errors.UnknownTopicOrPartitionException;
import org.jboss.resteasy.reactive.server.jaxrs.SseImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class MessageStreamResourceTest {
  private static final String TOPIC = "orders";

  private final MockConsumer<byte[], byte[]> consumer = new MockConsumer<>("earliest");
  private final MessageStreamResource resource =
      new MessageStreamResource(null, new KafkaProblems());

  @BeforeEach
  void topic() {
    var partition = new TopicPartition(TOPIC, 0);
    consumer.updatePartitions(TOPIC, List.of(new PartitionInfo(TOPIC, 0, null, null, null)));
    consumer.updateBeginningOffsets(Map.of(partition, 0L));
    consumer.updateEndOffsets(Map.of(partition, 0L));
  }

  @Test
  void cancellingTheStreamClosesTheTail() {
    var tail = new MessageTail(consumer, TOPIC, new TailStart.Latest(), null, null);
    var subscriber =
        resource.stream(tail, SseImpl.INSTANCE)
            .subscribe()
            .withSubscriber(AssertSubscriber.create(10));

    subscriber.cancel();

    var deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(1);
    while (!consumer.closed() && System.nanoTime() < deadline) Thread.onSpinWait();
    assertThat(consumer.closed()).isTrue();
  }

  @Test
  void aFailingTailEndsWithOneFailedEvent() {
    var tail = new MessageTail(consumer, TOPIC, new TailStart.Latest(), null, null);
    consumer.scheduleNopPollTask();
    consumer.schedulePollTask(
        () -> consumer.setPollException(new UnknownTopicOrPartitionException("orders is gone")));

    var subscriber =
        resource.stream(tail, SseImpl.INSTANCE)
            .subscribe()
            .withSubscriber(AssertSubscriber.create(10));

    subscriber.awaitCompletion(Duration.ofSeconds(5));
    assertThat(subscriber.getItems()).hasSize(1);
    var event = subscriber.getItems().getFirst();
    assertThat(event.getName()).isEqualTo("failed");
    @SuppressWarnings("unchecked")
    var data = (Map<String, Object>) event.getData();
    assertThat(data)
        .containsEntry("type", "urn:stackemu:problem:not-found")
        .containsEntry("status", 404)
        .containsEntry("detail", "orders is gone");
    var deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(1);
    while (!consumer.closed() && System.nanoTime() < deadline) Thread.onSpinWait();
    assertThat(consumer.closed()).isTrue();
  }
}
