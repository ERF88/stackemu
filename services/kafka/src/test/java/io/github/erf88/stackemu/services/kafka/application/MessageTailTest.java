package io.github.erf88.stackemu.services.kafka.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.kafka.domain.Content;
import io.github.erf88.stackemu.services.kafka.domain.Header;
import io.github.erf88.stackemu.services.kafka.domain.KafkaMessage;
import io.github.erf88.stackemu.services.kafka.domain.MessageBatch;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.concurrent.locks.LockSupport;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.LongStream;
import org.apache.kafka.clients.consumer.CloseOptions;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.apache.kafka.clients.consumer.ConsumerRecords;
import org.apache.kafka.clients.consumer.MockConsumer;
import org.apache.kafka.clients.consumer.OffsetAndTimestamp;
import org.apache.kafka.common.PartitionInfo;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.errors.UnknownTopicOrPartitionException;
import org.apache.kafka.common.errors.WakeupException;
import org.apache.kafka.common.header.internals.RecordHeader;
import org.apache.kafka.common.header.internals.RecordHeaders;
import org.apache.kafka.common.record.TimestampType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class MessageTailTest {
  private static final String TOPIC = "orders";
  private static final List<TopicPartition> PARTITIONS =
      IntStream.range(0, 3).mapToObj(p -> new TopicPartition(TOPIC, p)).toList();

  /** MockConsumer has no offsetsForTimes; this one answers from a fixed map. */
  private final Map<TopicPartition, Long> byTime = new HashMap<>();

  private final MockConsumer<byte[], byte[]> consumer =
      new MockConsumer<>("earliest") {
        @Override
        public Map<TopicPartition, OffsetAndTimestamp> offsetsForTimes(
            Map<TopicPartition, Long> timestamps, Duration timeout) {
          var result = new HashMap<TopicPartition, OffsetAndTimestamp>();
          timestamps
              .keySet()
              .forEach(
                  tp ->
                      result.put(
                          tp,
                          byTime.containsKey(tp)
                              ? new OffsetAndTimestamp(byTime.get(tp), 0L)
                              : null));
          return result;
        }
      };

  @BeforeEach
  void topic() {
    consumer.updatePartitions(TOPIC, infos());
    consumer.updateBeginningOffsets(offsets(0, 0, 0));
    consumer.updateEndOffsets(offsets(0, 0, 0));
  }

  private static List<PartitionInfo> infos() {
    return PARTITIONS.stream()
        .map(tp -> new PartitionInfo(TOPIC, tp.partition(), null, null, null))
        .toList();
  }

  @Test
  void historyReadOmitsNothingAndBatchesBy50() {
    var tail = new MessageTail(consumer, TOPIC, new TailStart.Earliest(), null, null);
    for (var p = 0; p < 3; p++) {
      for (var offset = 0; offset < 1_000; offset++)
        consumer.addRecord(record(p, offset, "k", "v"));
    }

    var batches = drain(tail);

    assertThat(batches)
        .allSatisfy(batch -> assertThat(batch.messages()).hasSizeLessThanOrEqualTo(50));
    assertThat(batches).allSatisfy(batch -> assertThat(batch.omitted()).isZero());
    var messages = messages(batches);
    assertThat(messages).hasSize(3_000);
    var byPartition = messages.stream().collect(Collectors.groupingBy(KafkaMessage::partition));
    assertThat(byPartition.keySet()).containsExactlyInAnyOrder(0, 1, 2);
    byPartition
        .values()
        .forEach(
            list ->
                assertThat(list)
                    .extracting(KafkaMessage::offset)
                    .isSortedAccordingTo(Comparator.naturalOrder())
                    .hasSize(1_000));
    tail.close();
  }

  @Test
  void historyPausesItsPartitionsWhilePendingIsFull() {
    var tail = new MessageTail(consumer, TOPIC, new TailStart.Earliest(), null, null);
    for (var offset = 0; offset < 2_000; offset++) consumer.addRecord(record(0, offset, "k", "v"));

    tail.next();
    assertThat(consumer.paused()).containsExactlyInAnyOrderElementsOf(PARTITIONS);

    drain(tail);
    assertThat(consumer.paused()).isEmpty();
    tail.close();
  }

  @Test
  void liveTailDropsTheOldestBeyond1000() {
    var tail = new MessageTail(consumer, TOPIC, new TailStart.Latest(), null, null);
    for (var offset = 0; offset < 3_000; offset++) consumer.addRecord(record(0, offset, "k", "v"));

    var batches = drain(tail);

    assertThat(batches.getFirst().omitted()).isEqualTo(2_000);
    assertThat(batches.subList(1, batches.size()))
        .allSatisfy(batch -> assertThat(batch.omitted()).isZero());
    assertThat(messages(batches))
        .extracting(KafkaMessage::offset)
        .containsExactlyElementsOf(LongStream.range(2_000, 3_000).boxed().toList());
    tail.close();
  }

  @Test
  void filtersMatchKeyAndValueIgnoringCase() {
    var keyed = new MessageTail(consumer, TOPIC, new TailStart.Earliest(), "ORD", null);
    consumer.addRecord(record(0, 0, "order-1", "{\"status\":\"PAID\"}"));
    consumer.addRecord(record(0, 1, null, "{\"status\":\"PAID\"}"));
    consumer.addRecord(record(0, 2, "customer-9", "{\"status\":\"PAID\"}"));
    consumer.addRecord(record(0, 3, "order-2", "{\"status\":\"open\"}"));

    assertThat(messages(drain(keyed))).extracting(KafkaMessage::offset).containsExactly(0L, 3L);
    keyed.close();

    var other = otherConsumer();
    var valued = new MessageTail(other, TOPIC, new TailStart.Earliest(), "", "paid");
    other.addRecord(record(0, 0, "order-1", "{\"status\":\"PAID\"}"));
    other.addRecord(record(0, 1, null, "{\"status\":\"PAID\"}"));
    other.addRecord(record(0, 2, "order-2", "{\"status\":\"open\"}"));

    assertThat(messages(drain(valued))).extracting(KafkaMessage::offset).containsExactly(0L, 1L);
    valued.close();
  }

  @Test
  void binaryAndNullContentSurvive() {
    var tail = new MessageTail(consumer, TOPIC, new TailStart.Earliest(), null, null);
    var headers =
        new RecordHeaders(
            List.of(
                new RecordHeader("bin", new byte[] {(byte) 0xfe, 0x00}),
                new RecordHeader("trace", "abc".getBytes(StandardCharsets.UTF_8))));
    consumer.addRecord(
        new ConsumerRecord<>(
            TOPIC,
            1,
            0,
            1_700_000_000_000L,
            TimestampType.CREATE_TIME,
            1,
            0,
            new byte[] {(byte) 0xff},
            null,
            headers,
            java.util.Optional.empty()));

    var message = messages(drain(tail)).getFirst();

    assertThat(message.partition()).isEqualTo(1);
    assertThat(message.timestamp()).isEqualTo(Instant.ofEpochMilli(1_700_000_000_000L));
    assertThat(message.key()).isEqualTo(new Content("/w==", true));
    assertThat(message.value()).isNull();
    assertThat(message.headers())
        .containsExactly(
            new Header("bin", new Content("/gA=", true)),
            new Header("trace", new Content("abc", false)));
    tail.close();
  }

  @Test
  void startsAtAnOffsetAndAtATimestamp() {
    consumer.updateBeginningOffsets(offsets(0, 2, 0));
    consumer.updateEndOffsets(offsets(10, 10, 3));

    var atOffset = new MessageTail(consumer, TOPIC, new TailStart.Offset(5), null, null);

    assertThat(PARTITIONS).extracting(consumer::position).containsExactly(5L, 5L, 3L);
    atOffset.close();

    var low = otherConsumer();
    low.updateBeginningOffsets(offsets(0, 2, 0));
    low.updateEndOffsets(offsets(10, 10, 3));
    var clamped = new MessageTail(low, TOPIC, new TailStart.Offset(1), null, null);
    assertThat(PARTITIONS).extracting(low::position).containsExactly(1L, 2L, 1L);
    clamped.close();

    var timed = otherConsumer();
    timed.updateEndOffsets(offsets(10, 10, 3));
    byTime.put(PARTITIONS.get(0), 7L);
    byTime.put(PARTITIONS.get(1), 2L);
    // partition 2 has nothing at or after the time: it starts at its end
    var atTime =
        new MessageTail(timed, TOPIC, new TailStart.Timestamp(Instant.ofEpochMilli(1)), null, null);
    assertThat(PARTITIONS).extracting(timed::position).containsExactly(7L, 2L, 3L);
    atTime.close();
  }

  @Test
  void anUnknownTopicIsNotFoundAndClosesTheConsumer() {
    assertThatThrownBy(
            () -> new MessageTail(consumer, "missing", new TailStart.Latest(), null, null))
        .isInstanceOf(UnknownTopicOrPartitionException.class);
    assertThat(consumer.closed()).isTrue();
  }

  @Test
  void parseNeedsTheValueOfItsMode() {
    assertThat(TailStart.parse(null, null, null)).isEqualTo(new TailStart.Latest());
    assertThat(TailStart.parse("earliest", null, null)).isEqualTo(new TailStart.Earliest());
    assertThat(TailStart.parse("offset", 4L, null)).isEqualTo(new TailStart.Offset(4));
    assertThat(TailStart.parse("timestamp", null, 9L))
        .isEqualTo(new TailStart.Timestamp(Instant.ofEpochMilli(9)));
    for (var bad :
        List.<Runnable>of(
            () -> TailStart.parse("offset", null, null),
            () -> TailStart.parse("timestamp", null, null),
            () -> TailStart.parse("offset", -1L, null),
            () -> TailStart.parse("sometime", null, null))) {
      assertThatThrownBy(bad::run)
          .isInstanceOf(StackEmuProblem.class)
          .satisfies(e -> assertThat(((StackEmuProblem) e).status()).isEqualTo(400));
    }
  }

  @Test
  void closeFromAnotherThreadEndsAPoll() throws Exception {
    var blocking = new BlockingConsumer();
    blocking.updatePartitions(TOPIC, infos());
    blocking.updateBeginningOffsets(offsets(0, 0, 0));
    blocking.updateEndOffsets(offsets(0, 0, 0));
    var tail = new MessageTail(blocking, TOPIC, new TailStart.Latest(), null, null);
    var errors = new CopyOnWriteArrayList<Throwable>();
    var poller =
        Thread.ofPlatform()
            .start(
                () -> {
                  try {
                    tail.next();
                  } catch (Throwable e) {
                    errors.add(e);
                  }
                });
    while (!blocking.polling) Thread.onSpinWait();

    var closer = Thread.ofPlatform().start(tail::close);
    closer.join(1_000);
    poller.join(1_000);

    assertThat(closer.isAlive()).isFalse();
    assertThat(poller.isAlive()).as("the poll ended long before its 5 s").isFalse();
    assertThat(blocking.closed()).isTrue();
    assertThat(blocking.misuse).isEmpty();
    assertThat(errors).isEmpty();
    // A closed tail answers empty and never touches the closed consumer again.
    assertThat(tail.next()).isEqualTo(new MessageBatch(List.of(), 0));
    tail.close();
    assertThat(blocking.misuse).isEmpty();
  }

  /**
   * Behaves like KafkaConsumer where it matters here: poll blocks until woken up, wakeup is the
   * only call safe from another thread, and any other overlapping call is recorded as misuse.
   */
  private static final class BlockingConsumer extends MockConsumer<byte[], byte[]> {
    final List<String> misuse = new CopyOnWriteArrayList<>();
    private final AtomicReference<Thread> user = new AtomicReference<>();
    private final AtomicBoolean woken = new AtomicBoolean();
    volatile boolean polling;

    BlockingConsumer() {
      super("earliest");
    }

    @Override
    public ConsumerRecords<byte[], byte[]> poll(Duration timeout) {
      acquire("poll");
      try {
        if (closed()) misuse.add("poll after close");
        polling = true;
        var deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (!woken.get() && System.nanoTime() < deadline) Thread.onSpinWait();
        polling = false;
        if (woken.getAndSet(false)) {
          LockSupport.parkNanos(TimeUnit.MILLISECONDS.toNanos(50)); // like a poll unwinding I/O
          throw new WakeupException();
        }
        return ConsumerRecords.empty();
      } finally {
        release();
      }
    }

    @Override
    public void wakeup() {
      woken.set(true);
    }

    @Override
    public void close() {
      close(CloseOptions.timeout(Duration.ZERO));
    }

    @Override
    public void close(CloseOptions options) {
      acquire("close");
      try {
        if (closed()) misuse.add("closed twice");
        super.close(options);
      } finally {
        release();
      }
    }

    private void acquire(String call) {
      if (!user.compareAndSet(null, Thread.currentThread())) misuse.add(call + " while in use");
    }

    private void release() {
      user.compareAndSet(Thread.currentThread(), null);
    }
  }

  private MockConsumer<byte[], byte[]> otherConsumer() {
    var other =
        new MockConsumer<byte[], byte[]>("earliest") {
          @Override
          public Map<TopicPartition, OffsetAndTimestamp> offsetsForTimes(
              Map<TopicPartition, Long> timestamps, Duration timeout) {
            return consumer.offsetsForTimes(timestamps, timeout);
          }
        };
    other.updatePartitions(TOPIC, infos());
    other.updateBeginningOffsets(offsets(0, 0, 0));
    other.updateEndOffsets(offsets(0, 0, 0));
    return other;
  }

  private static List<MessageBatch> drain(MessageTail tail) {
    var batches = new ArrayList<MessageBatch>();
    for (var i = 0; i < 1_000; i++) {
      var batch = tail.next();
      if (batch.messages().isEmpty() && batch.omitted() == 0) return batches;
      batches.add(batch);
    }
    throw new AssertionError("the tail never ran dry");
  }

  private static List<KafkaMessage> messages(List<MessageBatch> batches) {
    return batches.stream().flatMap(batch -> batch.messages().stream()).toList();
  }

  private static Map<TopicPartition, Long> offsets(long p0, long p1, long p2) {
    return Map.of(PARTITIONS.get(0), p0, PARTITIONS.get(1), p1, PARTITIONS.get(2), p2);
  }

  private static ConsumerRecord<byte[], byte[]> record(
      int partition, long offset, String key, String value) {
    return new ConsumerRecord<>(TOPIC, partition, offset, bytes(key), bytes(value));
  }

  private static byte[] bytes(String text) {
    return text == null ? null : text.getBytes(StandardCharsets.UTF_8);
  }
}
