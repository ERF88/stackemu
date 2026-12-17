package io.github.erf88.stackemu.services.wiremock.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.wiremock.TestWireMock;
import io.github.erf88.stackemu.services.wiremock.domain.RequestSummary;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse.BodyHandlers;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.testcontainers.containers.GenericContainer;

@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class JournalIT {
  private static final ObjectMapper JSON = new ObjectMapper();
  private static GenericContainer<?> container;
  private static AdminClient admin;
  private static HttpClient http;
  private static String base;

  @BeforeAll
  static void start() {
    container = TestWireMock.start();
    var endpoint = TestWireMock.http(container);
    admin = AdminClient.connect(endpoint);
    http = HttpClient.newHttpClient();
    base = "http://" + endpoint.host() + ":" + endpoint.port();
  }

  @AfterAll
  static void stop() {
    http.close();
    admin.close();
    container.stop();
  }

  @BeforeEach
  void clean() {
    admin.delete("mappings");
    Journal.clear(admin);
  }

  private static ObjectNode mapping(String text) {
    try {
      return (ObjectNode) JSON.readTree(text);
    } catch (IOException e) {
      throw new IllegalArgumentException(e);
    }
  }

  private static void call(String method, String path, byte[] body) throws Exception {
    var request =
        HttpRequest.newBuilder(URI.create(base + path))
            .method(method, BodyPublishers.ofByteArray(body))
            .build();
    http.send(request, BodyHandlers.discarding());
  }

  @Test
  void liveRequestsReachTheTail() throws Exception {
    MockOperations.create(
        admin,
        mapping(
            "{\"request\":{\"method\":\"GET\",\"url\":\"/hello\"},"
                + "\"response\":{\"status\":200,\"body\":\"hi\"}}"));
    var tail = new JournalTail(() -> admin);
    assertThat(tail.poll()).isEmpty();

    call("GET", "/hello", new byte[0]);
    call("GET", "/nothing", new byte[0]);
    call("POST", "/nothing", new byte[] {(byte) 0x89, 'P', 'N', 'G', 0, (byte) 0xff});

    var seen = new ArrayList<RequestSummary>();
    for (var i = 0; i < 20 && seen.size() < 3; i++) {
      seen.addAll(tail.poll());
      if (seen.size() < 3) Thread.sleep(250);
    }
    assertThat(seen)
        .extracting(RequestSummary::url)
        .containsExactly("/hello", "/nothing", "/nothing");
    assertThat(seen).extracting(RequestSummary::matched).containsExactly(true, false, false);
    assertThat(seen.getFirst().mockId()).isNotNull();
    assertThat(seen.get(1).mockId()).isNull();

    var binary = Journal.get(admin, seen.get(2).id());
    assertThat(binary.requestBody().base64()).isTrue();
    assertThat(binary.requestBody().text()).isEqualTo("iVBORwD/");
  }

  @Test
  void getAndClear() throws Exception {
    call("GET", "/gone", new byte[0]);
    List<RequestSummary> seen = new JournalTail(() -> admin).poll();
    assertThat(seen).hasSize(1);
    var details = Journal.get(admin, seen.getFirst().id());
    assertThat(details.summary().url()).isEqualTo("/gone");
    assertThat(details.requestHeaders()).isNotEmpty();
    assertThat(details.requestBody()).isNull();

    Journal.clear(admin);
    assertThat(new JournalTail(() -> admin).poll()).isEmpty();
    assertThatThrownBy(() -> Journal.get(admin, seen.getFirst().id()))
        .isInstanceOfSatisfying(
            StackEmuProblem.class,
            p -> {
              assertThat(p.status()).isEqualTo(404);
              assertThat(p.getMessage())
                  .isEqualTo("Request " + seen.getFirst().id() + " is no longer in the journal");
            });
  }
}
