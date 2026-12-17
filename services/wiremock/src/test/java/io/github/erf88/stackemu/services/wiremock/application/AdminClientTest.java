package io.github.erf88.stackemu.services.wiremock.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import io.github.erf88.stackemu.core.module.Endpoint;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class AdminClientTest {
  private static final ObjectMapper JSON = new ObjectMapper();
  private HttpServer server;
  private AdminClient client;

  @BeforeEach
  void start() throws Exception {
    server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    server.start();
    client = AdminClient.connect(new Endpoint("127.0.0.1", server.getAddress().getPort()));
  }

  @AfterEach
  void stop() {
    client.close();
    server.stop(0);
  }

  @Test
  void sendsJsonAndReadsJson() throws Exception {
    var seen = new AtomicReference<String>();
    server.createContext(
        "/__admin/mappings",
        exchange -> {
          seen.set(
              exchange.getRequestMethod()
                  + " "
                  + exchange.getRequestHeaders().getFirst("Content-Type")
                  + " "
                  + new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
          var answer = "{\"id\":\"a\"}".getBytes(StandardCharsets.UTF_8);
          exchange.sendResponseHeaders(201, answer.length);
          exchange.getResponseBody().write(answer);
          exchange.close();
        });

    var stored = client.post("mappings", JSON.readTree("{\"request\":{\"url\":\"/x\"}}"));

    assertThat(stored.path("id").asText()).isEqualTo("a");
    assertThat(seen.get()).isEqualTo("POST application/json {\"request\":{\"url\":\"/x\"}}");
  }

  @Test
  void anEmptySuccessGivesNullNode() throws Exception {
    server.createContext(
        "/__admin/requests",
        exchange -> {
          exchange.sendResponseHeaders(200, -1);
          exchange.close();
        });

    client.delete("requests");
    assertThat(client.get("requests").isNull()).isTrue();
  }

  @Test
  void turnsErrorBodiesIntoAdminException() {
    server.createContext(
        "/__admin/mappings",
        exchange -> {
          var body =
              "{\"errors\":[{\"code\":10,\"source\":{\"pointer\":\"/request/foo\"},\"title\":\"Error parsing JSON\",\"detail\":\"Unrecognized field foo\"}]}"
                  .getBytes(StandardCharsets.UTF_8);
          exchange.sendResponseHeaders(422, body.length);
          exchange.getResponseBody().write(body);
          exchange.close();
        });

    assertThatThrownBy(() -> client.post("mappings", JSON.createObjectNode()))
        .isInstanceOfSatisfying(
            AdminException.class,
            e -> {
              assertThat(e.status()).isEqualTo(422);
              assertThat(e.reason()).isEqualTo("Unrecognized field foo");
              assertThat(e.body().at("/errors/0/source/pointer").asText())
                  .isEqualTo("/request/foo");
            });
  }

  @Test
  void anErrorWithoutABodyUsesTheStatusLine() {
    server.createContext(
        "/__admin/mappings/x",
        exchange -> {
          exchange.sendResponseHeaders(404, -1);
          exchange.close();
        });

    assertThatThrownBy(() -> client.get("mappings/x"))
        .isInstanceOfSatisfying(
            AdminException.class,
            e -> {
              assertThat(e.status()).isEqualTo(404);
              assertThat(e.reason()).isEqualTo("HTTP 404");
            });
  }

  @Test
  void putBytesSendsRawBytes() {
    var seen = new AtomicReference<byte[]>();
    server.createContext(
        "/__admin/files/sub/a.bin",
        exchange -> {
          seen.set(exchange.getRequestBody().readAllBytes());
          exchange.sendResponseHeaders(200, -1);
          exchange.close();
        });
    var bytes = new byte[] {0, 1, (byte) 0xff, (byte) 0xc3, 0x28};

    client.putBytes("files/sub/a.bin", bytes);

    assertThat(seen.get()).isEqualTo(bytes);
  }

  @Test
  void aClosedPortIsUnreachable() throws Exception {
    int port;
    try (var socket = new ServerSocket(0)) {
      port = socket.getLocalPort();
    }
    try (var lost = AdminClient.connect(new Endpoint("127.0.0.1", port))) {
      assertThatThrownBy(() -> lost.get("health")).isInstanceOf(AdminUnreachable.class);
    }
  }

  @Test
  void segmentEncodesOneSegment() {
    assertThat(AdminClient.segment("a b/ç")).isEqualTo("a%20b%2F%C3%A7");
  }
}
