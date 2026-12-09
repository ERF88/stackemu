package io.github.erf88.stackemu.services.kafka.application;

import io.github.erf88.stackemu.services.kafka.domain.Content;
import io.github.erf88.stackemu.services.kafka.domain.Header;
import io.github.erf88.stackemu.services.kafka.domain.KafkaMessage;
import io.github.erf88.stackemu.services.kafka.domain.MessageBatch;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.locks.ReentrantLock;
import org.apache.kafka.clients.consumer.CloseOptions;
import org.apache.kafka.clients.consumer.Consumer;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.errors.UnknownTopicOrPartitionException;
import org.apache.kafka.common.errors.WakeupException;

/**
 * Reads one topic from a start position, as batches of decoded and filtered messages.
 *
 * <p>The consumer is used by one thread at a time: {@link #next()} and the closing of the consumer
 * both run under {@code using}. {@link #stop()} may come from any thread and never closes anything:
 * it raises {@code closing} and wakes the consumer up (the one call Kafka allows from another
 * thread), so a poll in progress ends and its thread closes the consumer on the way out. {@link
 * #close()} stops and then closes the consumer, unless another thread is inside {@link #next()},
 * which then closes it itself.
 */
public final class MessageTail implements AutoCloseable {
  static final int BATCH = 50;
  static final int PENDING_LIMIT = 1_000;
  static final int RESUME_BELOW = 500;
  private static final Duration POLL = Duration.ofMillis(100);
  private static final Duration TIMEOUT = Duration.ofSeconds(15);
  private static final Duration CLOSE_TIMEOUT = Duration.ofSeconds(1);

  private final Consumer<byte[], byte[]> consumer;
  private final boolean live;
  private final String keyFilter;
  private final String valueFilter;
  private final ArrayDeque<KafkaMessage> pending = new ArrayDeque<>();
  private final ReentrantLock using = new ReentrantLock();
  private volatile boolean closing;
  private volatile boolean closed;
  private boolean paused;
  private long omitted;

  public MessageTail(
      Consumer<byte[], byte[]> consumer,
      String topic,
      TailStart start,
      String keyFilter,
      String valueFilter) {
    this.consumer = consumer;
    this.live = start instanceof TailStart.Latest;
    this.keyFilter = lower(keyFilter);
    this.valueFilter = lower(valueFilter);
    try {
      var infos = consumer.partitionsFor(topic, TIMEOUT);
      if (infos == null || infos.isEmpty()) {
        throw new UnknownTopicOrPartitionException("Topic " + topic + " does not exist");
      }
      var partitions =
          infos.stream().map(info -> new TopicPartition(topic, info.partition())).toList();
      consumer.assign(partitions);
      seek(partitions, start);
    } catch (RuntimeException e) {
      consumer.close(CloseOptions.timeout(CLOSE_TIMEOUT));
      throw e;
    }
  }

  /**
   * Polls once and returns up to 50 pending messages, with how many were dropped since the last
   * batch. Never sleeps: the caller paces the calls. A closed tail answers an empty batch.
   */
  public MessageBatch next() {
    using.lock();
    try {
      if (closing || closed) return new MessageBatch(List.of(), 0);
      try {
        for (var record : consumer.poll(POLL)) {
          var message = decode(record);
          if (matches(message)) pending.addLast(message);
        }
      } catch (WakeupException e) {
        return new MessageBatch(List.of(), 0); // close() woke the poll up
      }
      if (live) {
        while (pending.size() > PENDING_LIMIT) {
          pending.removeFirst();
          omitted++;
        }
      }
      var messages = new ArrayList<KafkaMessage>(Math.min(BATCH, pending.size()));
      while (messages.size() < BATCH && !pending.isEmpty()) messages.add(pending.removeFirst());
      if (!live) pace();
      var batch = new MessageBatch(messages, omitted);
      omitted = 0;
      return batch;
    } finally {
      using.unlock();
      closeIfAsked();
    }
  }

  /**
   * Asks the tail to stop, from any thread, without closing the consumer: a poll in progress ends
   * at once and closes it, and any later {@link #next()} answers empty; the user's {@link #close()}
   * closes it otherwise.
   */
  public void stop() {
    closing = true;
    if (!closed) consumer.wakeup();
  }

  /** Stops and closes the consumer; safe from any thread, and more than once. */
  @Override
  public void close() {
    stop();
    closeIfAsked();
  }

  /** In history modes, stops fetching while pending is full instead of dropping anything. */
  private void pace() {
    if (!paused && pending.size() >= PENDING_LIMIT) {
      consumer.pause(consumer.assignment());
      paused = true;
    } else if (paused && pending.size() < RESUME_BELOW) {
      consumer.resume(consumer.assignment());
      paused = false;
    }
  }

  /**
   * Closes the consumer once {@code closing} is raised, if no other thread is using it. A thread
   * still inside {@link #next()} holds the lock and closes it itself on the way out.
   */
  private void closeIfAsked() {
    if (closing && using.tryLock()) {
      try {
        if (!closed) {
          closed = true;
          consumer.close(CloseOptions.timeout(CLOSE_TIMEOUT));
        }
      } finally {
        using.unlock();
      }
    }
  }

  private void seek(List<TopicPartition> partitions, TailStart start) {
    var begin = consumer.beginningOffsets(partitions, TIMEOUT);
    var end = consumer.endOffsets(partitions, TIMEOUT);
    switch (start) {
      case TailStart.Latest() -> partitions.forEach(tp -> consumer.seek(tp, end.get(tp)));
      case TailStart.Earliest() -> partitions.forEach(tp -> consumer.seek(tp, begin.get(tp)));
      case TailStart.Offset(var offset) ->
          partitions.forEach(
              tp -> consumer.seek(tp, Math.clamp(offset, begin.get(tp), end.get(tp))));
      case TailStart.Timestamp(var at) -> {
        var times = new HashMap<TopicPartition, Long>();
        partitions.forEach(tp -> times.put(tp, at.toEpochMilli()));
        var found = consumer.offsetsForTimes(times, TIMEOUT);
        partitions.forEach(
            tp -> {
              var hit = found.get(tp); // nothing at or after the time: start at the end
              consumer.seek(tp, hit == null ? end.get(tp) : hit.offset());
            });
      }
    }
  }

  private boolean matches(KafkaMessage message) {
    if (keyFilter != null && !contains(message.key(), keyFilter)) return false;
    return valueFilter == null || contains(message.value(), valueFilter);
  }

  private static boolean contains(Content content, String filter) {
    return content != null && content.text().toLowerCase(Locale.ROOT).contains(filter);
  }

  private static String lower(String filter) {
    return filter == null || filter.isEmpty() ? null : filter.toLowerCase(Locale.ROOT);
  }

  private static KafkaMessage decode(ConsumerRecord<byte[], byte[]> record) {
    var headers = new ArrayList<Header>();
    record.headers().forEach(h -> headers.add(new Header(h.key(), content(h.value()))));
    return new KafkaMessage(
        record.partition(),
        record.offset(),
        Instant.ofEpochMilli(record.timestamp()),
        content(record.key()),
        content(record.value()),
        headers);
  }

  /** Valid UTF-8 as text, anything else as base64; null stays null. */
  static Content content(byte[] bytes) {
    if (bytes == null) return null;
    try {
      var text =
          StandardCharsets.UTF_8
              .newDecoder()
              .onMalformedInput(CodingErrorAction.REPORT)
              .onUnmappableCharacter(CodingErrorAction.REPORT)
              .decode(ByteBuffer.wrap(bytes))
              .toString();
      return new Content(text, false);
    } catch (CharacterCodingException e) {
      return new Content(Base64.getEncoder().encodeToString(bytes), true);
    }
  }
}
