package io.github.erf88.stackemu.services.kafka.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.util.concurrent.CompletableFuture;
import org.apache.kafka.common.KafkaException;
import org.apache.kafka.common.errors.TimeoutException;
import org.apache.kafka.common.errors.TopicExistsException;
import org.junit.jupiter.api.Test;

class FuturesTest {
  @Test
  void aKafkaFailureIsRethrownAsItself() {
    var failed = CompletableFuture.failedFuture(new TopicExistsException("orders exists"));

    assertThatThrownBy(() -> Futures.get(failed))
        .isInstanceOf(TopicExistsException.class)
        .hasMessage("orders exists");
  }

  @Test
  void anyOtherFailureIsWrappedInAKafkaException() {
    var failed = CompletableFuture.failedFuture(new IllegalStateException("boom"));

    assertThatThrownBy(() -> Futures.get(failed))
        .isExactlyInstanceOf(KafkaException.class)
        .hasRootCauseMessage("boom");
  }

  @Test
  void noAnswerInTimeIsAKafkaTimeout() {
    assertThatThrownBy(() -> Futures.get(new CompletableFuture<>(), Duration.ofMillis(10)))
        .isInstanceOf(TimeoutException.class)
        .hasMessageStartingWith("no answer within");
  }

  @Test
  void aSubSecondTimeoutIsReportedInMilliseconds() {
    assertThatThrownBy(() -> Futures.get(new CompletableFuture<>(), Duration.ofMillis(10)))
        .hasMessage("no answer within 10 ms");
  }

  @Test
  void anInterruptKeepsTheFlagAndFails() {
    Thread.currentThread().interrupt();
    try {
      assertThatThrownBy(() -> Futures.get(new CompletableFuture<>()))
          .isExactlyInstanceOf(KafkaException.class)
          .hasMessage("interrupted while waiting for Kafka");
      assertThat(Thread.currentThread().isInterrupted()).isTrue();
    } finally {
      Thread.interrupted();
    }
  }
}
