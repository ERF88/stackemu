package io.github.erf88.stackemu.services.kafka.adapter.rest;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.concurrent.CompletionException;
import java.util.concurrent.ExecutionException;
import java.util.stream.Stream;
import org.apache.kafka.common.KafkaException;
import org.apache.kafka.common.errors.GroupIdNotFoundException;
import org.apache.kafka.common.errors.GroupNotEmptyException;
import org.apache.kafka.common.errors.InvalidConfigurationException;
import org.apache.kafka.common.errors.InvalidPartitionsException;
import org.apache.kafka.common.errors.InvalidReplicationFactorException;
import org.apache.kafka.common.errors.InvalidRequestException;
import org.apache.kafka.common.errors.InvalidTopicException;
import org.apache.kafka.common.errors.PolicyViolationException;
import org.apache.kafka.common.errors.RecordTooLargeException;
import org.apache.kafka.common.errors.TimeoutException;
import org.apache.kafka.common.errors.TopicExistsException;
import org.apache.kafka.common.errors.UnknownMemberIdException;
import org.apache.kafka.common.errors.UnknownTopicOrPartitionException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

class KafkaProblemsTest {
  private static final String STOP_CONSUMERS =
      "Stop the group's consumers before resetting its offsets";
  private final KafkaProblems problems = new KafkaProblems();

  static Stream<Arguments> cases() {
    return Stream.of(
        Arguments.of(new UnknownTopicOrPartitionException("gone"), "not-found", 404, "gone"),
        Arguments.of(new GroupIdNotFoundException("no group"), "not-found", 404, "no group"),
        Arguments.of(new TopicExistsException("exists"), "conflict", 409, "exists"),
        Arguments.of(new GroupNotEmptyException("busy"), "conflict", 409, STOP_CONSUMERS),
        Arguments.of(new UnknownMemberIdException("member"), "conflict", 409, STOP_CONSUMERS),
        Arguments.of(new InvalidTopicException("bad name"), "invalid-request", 400, "bad name"),
        Arguments.of(new InvalidPartitionsException("parts"), "invalid-request", 400, "parts"),
        Arguments.of(new InvalidReplicationFactorException("rf"), "invalid-request", 400, "rf"),
        Arguments.of(new InvalidConfigurationException("cfg"), "invalid-request", 400, "cfg"),
        Arguments.of(new InvalidRequestException("req"), "invalid-request", 400, "req"),
        Arguments.of(new PolicyViolationException("policy"), "invalid-request", 400, "policy"),
        Arguments.of(new RecordTooLargeException("big"), "invalid-request", 400, "big"),
        Arguments.of(
            new TimeoutException("slow"),
            "service-unreachable",
            503,
            "Kafka did not answer in time: slow"),
        Arguments.of(
            new KafkaException("broken"), "service-error", 502, "Kafka request failed: broken"));
  }

  @ParameterizedTest
  @MethodSource("cases")
  void mapsEachKafkaError(Throwable error, String kind, int status, String detail) {
    assertProblem(error, kind, status, detail);
  }

  @ParameterizedTest
  @MethodSource("cases")
  void unwrapsFutureExceptions(Throwable error, String kind, int status, String detail) {
    assertProblem(new ExecutionException(error), kind, status, detail);
    assertProblem(new CompletionException(error), kind, status, detail);
  }

  @Test
  void otherErrorsAreLeftToTheCaller() {
    assertThat(problems.translate(new IllegalStateException("boom"))).isEmpty();
    assertThat(problems.translate(new ExecutionException(new IllegalStateException("boom"))))
        .isEmpty();
  }

  private void assertProblem(Throwable error, String kind, int status, String detail) {
    var problem = problems.translate(error);

    assertThat(problem).isPresent();
    assertThat(problem.get().kind()).isEqualTo(kind);
    assertThat(problem.get().status()).isEqualTo(status);
    assertThat(problem.get().getMessage()).isEqualTo(detail);
  }
}
