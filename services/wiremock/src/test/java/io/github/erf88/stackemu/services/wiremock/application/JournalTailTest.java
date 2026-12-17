package io.github.erf88.stackemu.services.wiremock.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpServer;
import io.github.erf88.stackemu.core.module.Endpoint;
import io.github.erf88.stackemu.services.wiremock.domain.RequestSummary;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class JournalTailTest {
  private HttpServer server;
  private AdminClient client;
  private final List<String> queries = new CopyOnWriteArrayList<>();

  /** The journal as a stub WireMock holds it, newest first. */
  private volatile List<String> journal = List.of();

  @BeforeEach
  void start() throws IOException {
    server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    server.createContext(
        "/__admin/requests",
        exchange -> {
          queries.add(String.valueOf(exchange.getRequestURI().getRawQuery()));
          var body =
              ("{\"requests\":[" + String.join(",", journal) + "]}")
                  .getBytes(StandardCharsets.UTF_8);
          exchange.getResponseHeaders().add("Content-Type", "application/json");
          exchange.sendResponseHeaders(200, body.length);
          exchange.getResponseBody().write(body);
          exchange.close();
        });
    server.start();
    client = AdminClient.connect(new Endpoint("127.0.0.1", server.getAddress().getPort()));
  }

  @AfterEach
  void stop() {
    client.close();
    server.stop(0);
  }

  private static String entry(String id, long loggedDate) {
    return "{\"id\":\"%s\",\"request\":{\"url\":\"/x\",\"method\":\"GET\",\"loggedDate\":%d},\"response\":{\"status\":200},\"wasMatched\":false}"
        .formatted(id, loggedDate);
  }

  private static List<String> ids(List<RequestSummary> batch) {
    return batch.stream().map(RequestSummary::id).toList();
  }

  @Test
  void firstPollReturnsTheJournalOldestFirst() {
    journal = List.of(entry("c", 3000), entry("b", 2000), entry("a", 1000));
    var tail = new JournalTail(() -> client);
    assertThat(ids(tail.poll())).containsExactly("a", "b", "c");
    assertThat(queries.getFirst()).doesNotContain("since");
  }

  @Test
  void laterPollsReturnOnlyNewEntries() {
    journal = List.of(entry("b", 2000), entry("a", 1000));
    var tail = new JournalTail(() -> client);
    tail.poll();
    assertThat(ids(tail.poll())).isEmpty();
    journal = List.of(entry("c", 3000), entry("b", 2000));
    assertThat(ids(tail.poll())).containsExactly("c");
    assertThat(ids(tail.poll())).isEmpty();
  }

  @Test
  void requestsInTheSameMillisecondAreNotLost() {
    var tail = new JournalTail(() -> client);
    journal = List.of(entry("a", 1765843200123L));
    assertThat(ids(tail.poll())).containsExactly("a");
    journal = List.of(entry("b", 1765843200123L), entry("a", 1765843200123L));
    assertThat(ids(tail.poll())).containsExactly("b");
    assertThat(ids(tail.poll())).isEmpty();
    var query = new ArrayList<>(queries);
    assertThat(query.get(1)).contains("since=2025-12-15T23:59:50.123Z");
  }

  @Test
  void anEntryAppendedLateWithAnOlderDateIsStillEmitted() {
    var tail = new JournalTail(() -> client);
    journal = List.of(entry("x", 1000));
    tail.poll();
    journal = List.of(entry("b", 3000), entry("x", 1000));
    assertThat(ids(tail.poll())).containsExactly("b");
    journal = List.of(entry("b", 3000), entry("a", 2000), entry("x", 1000));
    assertThat(ids(tail.poll())).containsExactly("a");
    assertThat(ids(tail.poll())).isEmpty();
  }

  @Test
  void anEntryAlreadySentIsSkippedWhenReturnedAgain() {
    var tail = new JournalTail(() -> client);
    journal = List.of(entry("b", 2000), entry("a", 1000));
    assertThat(ids(tail.poll())).containsExactly("a", "b");
    assertThat(ids(tail.poll())).isEmpty();
  }

  @Test
  void theSeenSetStaysBounded() {
    var tail = new JournalTail(() -> client);
    var all = new ArrayList<String>();
    for (var i = 1; i <= 1100; i++) all.addFirst(entry("id" + i, i));
    journal = all;
    assertThat(tail.poll()).hasSize(1100);
    // the oldest ids were evicted, so a stub that still returns them re-emits them
    assertThat(ids(tail.poll())).contains("id1").doesNotContain("id1100");
  }
}
