package io.github.erf88.stackemu.services.rabbitmq.adapter.rest;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.erf88.stackemu.services.rabbitmq.application.ManagementException;
import io.github.erf88.stackemu.services.rabbitmq.application.ManagementUnreachable;
import java.net.ConnectException;
import java.net.http.HttpTimeoutException;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

class RabbitProblemsTest {
  private final RabbitProblems problems = new RabbitProblems();

  static Stream<Arguments> cases() {
    return Stream.of(
        Arguments.of(
            new ManagementException(404, "Object Not Found"), "not-found", 404, "Object Not Found"),
        Arguments.of(
            new ManagementException(
                400,
                "PRECONDITION_FAILED - inequivalent arg 'durable' for queue 'orders' in vhost '/': received 'false' but current is 'true'"),
            "conflict",
            409,
            "orders already exists with different settings: PRECONDITION_FAILED - inequivalent arg 'durable' for queue 'orders' in vhost '/': received 'false' but current is 'true'"),
        Arguments.of(
            new ManagementException(400, "inequivalent arg 'type'"),
            "conflict",
            409,
            "Resource already exists with different settings: inequivalent arg 'type'"),
        Arguments.of(
            new ManagementException(400, "Invalid name"), "invalid-request", 400, "Invalid name"),
        Arguments.of(
            new ManagementException(401, "Access refused"),
            "service-error",
            502,
            "RabbitMQ refused the request: Access refused"),
        Arguments.of(
            new ManagementException(403, "Forbidden"),
            "service-error",
            502,
            "RabbitMQ refused the request: Forbidden"),
        Arguments.of(
            new ManagementException(500, "boom"),
            "service-error",
            502,
            "RabbitMQ request failed: boom"),
        Arguments.of(
            new ManagementUnreachable(new ConnectException("refused")),
            "service-unreachable",
            503,
            "RabbitMQ did not answer in time: refused"),
        Arguments.of(
            new ManagementUnreachable(new HttpTimeoutException("request timed out")),
            "service-unreachable",
            503,
            "RabbitMQ did not answer in time: request timed out"));
  }

  @ParameterizedTest
  @MethodSource("cases")
  void mapsEachManagementError(Throwable error, String kind, int status, String detail) {
    var problem = problems.translate(error);

    assertThat(problem).isPresent();
    assertThat(problem.get().kind()).isEqualTo(kind);
    assertThat(problem.get().status()).isEqualTo(status);
    assertThat(problem.get().getMessage()).isEqualTo(detail);
  }

  @Test
  void otherErrorsAreLeftToTheCaller() {
    assertThat(problems.translate(new IllegalStateException("boom"))).isEmpty();
  }
}
