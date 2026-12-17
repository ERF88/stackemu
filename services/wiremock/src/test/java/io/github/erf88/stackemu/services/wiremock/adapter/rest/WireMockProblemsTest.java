package io.github.erf88.stackemu.services.wiremock.adapter.rest;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.erf88.stackemu.services.wiremock.application.AdminException;
import io.github.erf88.stackemu.services.wiremock.application.AdminUnreachable;
import java.net.ConnectException;
import java.net.http.HttpTimeoutException;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

class WireMockProblemsTest {
  private static final ObjectMapper JSON = new ObjectMapper();
  private final WireMockProblems problems = new WireMockProblems();

  private static JsonNode json(String text) {
    try {
      return JSON.readTree(text);
    } catch (Exception e) {
      throw new IllegalArgumentException(e);
    }
  }

  static Stream<Arguments> cases() {
    return Stream.of(
        Arguments.of(
            new AdminException(404, "HTTP 404", null),
            "not-found",
            404,
            "Not found in WireMock: HTTP 404"),
        Arguments.of(
            new AdminException(
                422,
                "Unrecognized field foo",
                json(
                    "{\"errors\":[{\"code\":10,\"source\":{\"pointer\":\"/request/foo\"},\"title\":\"Error parsing JSON\",\"detail\":\"Unrecognized field foo\"}]}")),
            "invalid-request",
            400,
            "Error parsing JSON at /request/foo: Unrecognized field foo"),
        Arguments.of(
            new AdminException(
                422,
                "bad",
                json(
                    "{\"errors\":[{\"code\":10,\"source\":{\"pointer\":\"\"},\"title\":\"Error parsing JSON\",\"detail\":\"bad\"}]}")),
            "invalid-request",
            400,
            "Error parsing JSON: bad"),
        Arguments.of(new AdminException(422, "HTTP 422", null), "invalid-request", 400, "HTTP 422"),
        Arguments.of(new AdminException(405, "HTTP 405", null), "invalid-request", 400, "HTTP 405"),
        Arguments.of(
            new AdminException(500, "boom", null),
            "service-error",
            502,
            "WireMock request failed: boom"),
        Arguments.of(
            new AdminUnreachable(new ConnectException("refused")),
            "service-unreachable",
            503,
            "WireMock did not answer in time: refused"),
        Arguments.of(
            new AdminUnreachable(new HttpTimeoutException("request timed out")),
            "service-unreachable",
            503,
            "WireMock did not answer in time: request timed out"));
  }

  @ParameterizedTest
  @MethodSource("cases")
  void mapsEachAdminError(Throwable error, String kind, int status, String detail) {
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
