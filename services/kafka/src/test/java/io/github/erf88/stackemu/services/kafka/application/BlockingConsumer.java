package io.github.erf88.stackemu.services.kafka.application;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.concurrent.locks.LockSupport;
import org.apache.kafka.clients.consumer.CloseOptions;
import org.apache.kafka.clients.consumer.ConsumerRecords;
import org.apache.kafka.clients.consumer.MockConsumer;
import org.apache.kafka.common.errors.WakeupException;

/**
 * Behaves like KafkaConsumer where it matters for closing a tail: poll blocks until woken up (up to
 * 5 s), wakeup is the only call safe from another thread, and any other overlapping call is
 * recorded as misuse. It remembers which thread closed it.
 */
public final class BlockingConsumer extends MockConsumer<byte[], byte[]> {
  public final List<String> misuse = new CopyOnWriteArrayList<>();
  public volatile boolean polling;
  public volatile Thread closedBy;
  private final AtomicReference<Thread> user = new AtomicReference<>();
  private final AtomicBoolean woken = new AtomicBoolean();

  public BlockingConsumer() {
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
      closedBy = Thread.currentThread();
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
