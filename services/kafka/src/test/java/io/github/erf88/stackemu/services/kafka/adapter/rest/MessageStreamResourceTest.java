package io.github.erf88.stackemu.services.kafka.adapter.rest;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.erf88.stackemu.core.orchestration.NotReady;
import io.github.erf88.stackemu.services.kafka.application.BlockingConsumer;
import io.github.erf88.stackemu.services.kafka.application.KafkaClients;
import io.github.erf88.stackemu.services.kafka.application.MessageTail;
import io.github.erf88.stackemu.services.kafka.application.TailStart;
import io.smallrye.mutiny.helpers.test.AssertSubscriber;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.apache.kafka.clients.consumer.CloseOptions;
import org.apache.kafka.clients.consumer.ConsumerRecords;
import org.apache.kafka.clients.consumer.MockConsumer;
import org.apache.kafka.common.KafkaException;
import org.apache.kafka.common.PartitionInfo;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.errors.UnknownTopicOrPartitionException;
import org.assertj.core.api.InstanceOfAssertFactories;
import org.jboss.resteasy.reactive.server.jaxrs.SseImpl;
import org.junit.jupiter.api.Test;

class MessageStreamResourceTest {
  private static final String TOPIC = "orders";

  /** Kafka stays ready until a test says it went away. */
  private volatile boolean kafkaDown;

  private final MessageStreamResource resource =
      new MessageStreamResource(
          new CurrentKafka(null) {
            @Override
            public KafkaClients clients() {
              if (kafkaDown) throw NotReady.problem("Kafka", Optional.empty());
              return null;
            }
          },
          new KafkaProblems());

  /** Polls return at once, so the pump spends its ticks asleep; it remembers who closed it. */
  private static final class QuickConsumer extends MockConsumer<byte[], byte[]> {
    final AtomicInteger polls = new AtomicInteger();
    volatile Thread closedBy;

    QuickConsumer() {
      super("earliest");
    }

    @Override
    public synchronized ConsumerRecords<byte[], byte[]> poll(Duration timeout) {
      polls.incrementAndGet();
      return super.poll(timeout);
    }

    @Override
    public synchronized void close(CloseOptions options) {
      closedBy = Thread.currentThread();
      super.close(options);
    }
  }

  private static <T extends MockConsumer<byte[], byte[]>> T withTopic(T consumer) {
    var partition = new TopicPartition(TOPIC, 0);
    consumer.updatePartitions(TOPIC, List.of(new PartitionInfo(TOPIC, 0, null, null, null)));
    consumer.updateBeginningOffsets(Map.of(partition, 0L));
    consumer.updateEndOffsets(Map.of(partition, 0L));
    return consumer;
  }

  @Test
  void aQuietStreamOpensAtOnceAndThenSendsKeepAliveComments() {
    var consumer = withTopic(new QuickConsumer());
    var tail = new MessageTail(consumer, TOPIC, new TailStart.Latest(), null, null);
    var started = System.nanoTime();
    var subscriber =
        resource.stream(tail, SseImpl.INSTANCE, Duration.ofMillis(400))
            .subscribe()
            .withSubscriber(AssertSubscriber.create(10));

    subscriber.awaitItems(1, Duration.ofSeconds(10));
    var opened = Duration.ofNanos(System.nanoTime() - started);
    subscriber.awaitItems(3, Duration.ofSeconds(10));
    var elapsed = Duration.ofNanos(System.nanoTime() - started);
    subscriber.cancel();

    assertThat(subscriber.getItems())
        .allSatisfy(
            event -> {
              assertThat(event.getComment()).isEqualTo("keep-alive");
              assertThat(event.getName()).isNull();
              assertThat(event.getData()).isNull();
            });
    assertThat(opened)
        .as("the first comment opens the response before any message arrives")
        .isLessThan(Duration.ofMillis(400));
    assertThat(elapsed)
        .as("then one comment per quiet interval, not per tick")
        .isGreaterThan(Duration.ofMillis(700));
  }

  @Test
  void cancellingClosesTheTailOnThePumpThread() {
    var consumer = withTopic(new QuickConsumer());
    var tail = new MessageTail(consumer, TOPIC, new TailStart.Latest(), null, null);
    var subscriber =
        resource.stream(tail, SseImpl.INSTANCE)
            .subscribe()
            .withSubscriber(AssertSubscriber.create(10));
    while (consumer.polls.get() == 0) Thread.onSpinWait();
    sleep(50); // the pump is now asleep between ticks, holding nothing

    subscriber.cancel();

    awaitClosed(consumer);
    assertThat(consumer.closedBy).isNotSameAs(Thread.currentThread());
    assertThat(consumer.closedBy.getName()).isEqualTo("kafka-tail");
  }

  @Test
  void cancellingEndsABlockedPollAtOnce() {
    var consumer = withTopic(new BlockingConsumer());
    var tail = new MessageTail(consumer, TOPIC, new TailStart.Latest(), null, null);
    var subscriber =
        resource.stream(tail, SseImpl.INSTANCE)
            .subscribe()
            .withSubscriber(AssertSubscriber.create(10));
    while (!consumer.polling) Thread.onSpinWait();

    subscriber.cancel(); // without a wakeup the poll would block for 5 s

    awaitClosed(consumer);
    assertThat(consumer.closedBy.getName()).isEqualTo("kafka-tail");
    assertThat(consumer.misuse).isEmpty();
  }

  @Test
  void aTailThatFailsToCloseStillCompletesTheStream() {
    var consumer =
        withTopic(
            new MockConsumer<byte[], byte[]>("earliest") {
              @Override
              public synchronized void close(CloseOptions options) {
                super.close(options);
                throw new KafkaException("close interrupted");
              }
            });
    var tail = new MessageTail(consumer, TOPIC, new TailStart.Latest(), null, null);
    consumer.scheduleNopPollTask();
    consumer.schedulePollTask(
        () -> consumer.setPollException(new UnknownTopicOrPartitionException("orders is gone")));

    var subscriber =
        resource.stream(tail, SseImpl.INSTANCE)
            .subscribe()
            .withSubscriber(AssertSubscriber.create(10));

    subscriber.awaitCompletion(Duration.ofSeconds(5));
    subscriber.assertCompleted();
  }

  @Test
  void aFailingTailEndsWithOneFailedEvent() {
    var consumer = withTopic(new MockConsumer<byte[], byte[]>("earliest"));
    var tail = new MessageTail(consumer, TOPIC, new TailStart.Latest(), null, null);
    consumer.scheduleNopPollTask();
    consumer.schedulePollTask(
        () -> consumer.setPollException(new UnknownTopicOrPartitionException("orders is gone")));

    var subscriber =
        resource.stream(tail, SseImpl.INSTANCE)
            .subscribe()
            .withSubscriber(AssertSubscriber.create(10));

    subscriber.awaitCompletion(Duration.ofSeconds(5));
    var events = subscriber.getItems().stream().filter(e -> e.getComment() == null).toList();
    assertThat(events).hasSize(1);
    var event = events.getFirst();
    assertThat(event.getName()).isEqualTo("failed");
    @SuppressWarnings("unchecked")
    var data = (Map<String, Object>) event.getData();
    assertThat(data)
        .containsEntry("type", "urn:stackemu:problem:not-found")
        .containsEntry("status", 404)
        .containsEntry("detail", "orders is gone");
    awaitClosed(consumer);
  }

  @Test
  void withoutDemandThePumpLeavesTheTailAlone() {
    var consumer = withTopic(new QuickConsumer());
    var tail = new MessageTail(consumer, TOPIC, new TailStart.Latest(), null, null);
    var subscriber =
        resource.stream(tail, SseImpl.INSTANCE)
            .subscribe()
            .withSubscriber(AssertSubscriber.create());

    sleep(600); // two ticks or more

    assertThat(consumer.polls).as("a slow client leaves the records in Kafka").hasValue(0);
    subscriber.cancel();
    awaitClosed(consumer);
  }

  @Test
  void anErrorStillEndsTheStreamWithAFailedEvent() {
    var consumer =
        withTopic(
            new MockConsumer<byte[], byte[]>("earliest") {
              @Override
              public synchronized ConsumerRecords<byte[], byte[]> poll(Duration timeout) {
                throw new AssertionError("broken");
              }
            });
    var tail = new MessageTail(consumer, TOPIC, new TailStart.Latest(), null, null);

    var subscriber =
        resource.stream(tail, SseImpl.INSTANCE)
            .subscribe()
            .withSubscriber(AssertSubscriber.create(10));

    subscriber.awaitCompletion(Duration.ofSeconds(5));
    assertThat(subscriber.getItems())
        .singleElement()
        .satisfies(
            event -> {
              assertThat(event.getName()).isEqualTo("failed");
              assertThat(event.getData())
                  .asInstanceOf(InstanceOfAssertFactories.MAP)
                  .containsEntry("status", 500);
            });
    awaitClosed(consumer);
  }

  @Test
  void kafkaGoingAwayEndsTheStreamWithServiceNotReady() {
    var consumer = withTopic(new QuickConsumer());
    var tail = new MessageTail(consumer, TOPIC, new TailStart.Latest(), null, null);
    var subscriber =
        resource.stream(tail, SseImpl.INSTANCE)
            .subscribe()
            .withSubscriber(AssertSubscriber.create(10));
    while (consumer.polls.get() == 0) Thread.onSpinWait();

    kafkaDown = true;

    subscriber.awaitCompletion(Duration.ofSeconds(5));
    assertThat(subscriber.getItems())
        .filteredOn(e -> e.getComment() == null)
        .singleElement()
        .satisfies(
            event -> {
              assertThat(event.getName()).isEqualTo("failed");
              assertThat(event.getData())
                  .asInstanceOf(InstanceOfAssertFactories.MAP)
                  .containsEntry("type", "urn:stackemu:problem:service-not-ready")
                  .containsEntry("detail", "Kafka is not declared in stackemu.yaml");
            });
    awaitClosed(consumer);
  }

  /** Closed within 1 s of the cancellation or the failure. */
  private static void awaitClosed(MockConsumer<byte[], byte[]> consumer) {
    var deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(1);
    while (!consumer.closed() && System.nanoTime() < deadline) Thread.onSpinWait();
    assertThat(consumer.closed()).isTrue();
  }

  private static void sleep(long millis) {
    try {
      Thread.sleep(millis);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new AssertionError(e);
    }
  }
}
