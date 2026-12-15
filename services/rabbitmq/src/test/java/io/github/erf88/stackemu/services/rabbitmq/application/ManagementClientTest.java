package io.github.erf88.stackemu.services.rabbitmq.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.node.NullNode;
import com.sun.net.httpserver.HttpServer;
import io.github.erf88.stackemu.core.module.Endpoint;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ManagementClientTest {
  private HttpServer server;
  private ManagementClient client;
  private final AtomicReference<String> method = new AtomicReference<>();
  private final AtomicReference<String> rawPath = new AtomicReference<>();
  private final AtomicReference<String> authorization = new AtomicReference<>();
  private final AtomicReference<String> contentType = new AtomicReference<>();
  private final AtomicReference<String> accept = new AtomicReference<>();
  private final AtomicReference<String> requestBody = new AtomicReference<>();
  private volatile int status = 200;
  private volatile String responseBody = "{}";

  @BeforeEach
  void start() throws IOException {
    server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
    server.createContext(
        "/",
        exchange -> {
          method.set(exchange.getRequestMethod());
          rawPath.set(exchange.getRequestURI().getRawPath());
          authorization.set(exchange.getRequestHeaders().getFirst("Authorization"));
          contentType.set(exchange.getRequestHeaders().getFirst("Content-Type"));
          accept.set(exchange.getRequestHeaders().getFirst("Accept"));
          requestBody.set(
              new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
          var bytes = responseBody.getBytes(StandardCharsets.UTF_8);
          exchange.sendResponseHeaders(status, bytes.length == 0 ? -1 : bytes.length);
          if (bytes.length > 0) exchange.getResponseBody().write(bytes);
          exchange.close();
        });
    server.start();
    client =
        ManagementClient.connect(
            new Endpoint("127.0.0.1", server.getAddress().getPort()), "guest", "secret");
  }

  @AfterEach
  void stop() {
    client.close();
    server.stop(0);
  }

  @Test
  void sendsBasicAuthAndJson() {
    responseBody = "{\"routed\":true}";

    var answer = client.post("exchanges/%2F/orders/publish", java.util.Map.of("routing_key", "k"));

    assertThat(answer.get("routed").asBoolean()).isTrue();
    assertThat(method.get()).isEqualTo("POST");
    assertThat(rawPath.get()).isEqualTo("/api/exchanges/%2F/orders/publish");
    assertThat(authorization.get())
        .isEqualTo(
            "Basic "
                + Base64.getEncoder()
                    .encodeToString("guest:secret".getBytes(StandardCharsets.UTF_8)));
    assertThat(contentType.get()).startsWith("application/json");
    assertThat(requestBody.get()).isEqualTo("{\"routing_key\":\"k\"}");
  }

  @Test
  void aSuccessWithNoBodyGivesNullNode() {
    status = 204;
    responseBody = "";

    assertThat(client.put("queues/%2F/q", java.util.Map.of("durable", true)))
        .isEqualTo(NullNode.getInstance());
    client.delete("queues/%2F/q");
    assertThat(method.get()).isEqualTo("DELETE");
  }

  @Test
  void encodesOddNamesAsOneSegment() {
    assertThat(ManagementClient.segment("orders/eu")).isEqualTo("orders%2Feu");
    assertThat(ManagementClient.segment("pedidos ção #1"))
        .isEqualTo("pedidos%20%C3%A7%C3%A3o%20%231");
    assertThat(ManagementClient.segment("a-b_c.d~e")).isEqualTo("a-b_c.d~e");
    assertThat(ManagementClient.segment("100%*")).isEqualTo("100%25%2A");

    client.get("queues/%2F/" + ManagementClient.segment("orders/eu"));
    assertThat(rawPath.get()).isEqualTo("/api/queues/%2F/orders%2Feu");
  }

  @Test
  void turnsErrorBodiesIntoManagementException() {
    status = 400;
    responseBody = "{\"error\":\"bad_request\",\"reason\":\"inequivalent arg 'durable'\"}";

    assertThatThrownBy(() -> client.put("queues/%2F/q", java.util.Map.of()))
        .isInstanceOfSatisfying(
            ManagementException.class,
            e -> {
              assertThat(e.status()).isEqualTo(400);
              assertThat(e.reason()).isEqualTo("inequivalent arg 'durable'");
            });
  }

  @Test
  void anErrorWithoutAReasonUsesTheStatusLine() {
    status = 404;
    responseBody = "Not Found";

    assertThatThrownBy(() -> client.get("queues/%2F/missing"))
        .isInstanceOfSatisfying(
            ManagementException.class,
            e -> {
              assertThat(e.status()).isEqualTo(404);
              assertThat(e.reason()).isEqualTo("HTTP 404");
            });
  }

  @Test
  void aClosedPortIsUnreachable() throws IOException {
    int closed;
    try (var socket = new ServerSocket(0)) {
      closed = socket.getLocalPort();
    }
    try (var other = ManagementClient.connect(new Endpoint("127.0.0.1", closed), "g", "g")) {
      assertThatThrownBy(() -> other.get("overview")).isInstanceOf(ManagementUnreachable.class);
    }
  }

  @Test
  void aBrokerThatDropsTheConnectionIsUnreachable() throws IOException {
    try (var socket = new ServerSocket(0)) {
      var accepting =
          Thread.ofVirtual()
              .start(
                  () -> {
                    try {
                      while (true) socket.accept().close();
                    } catch (IOException ignored) {
                      // the test is over
                    }
                  });
      try (var other =
          ManagementClient.connect(new Endpoint("127.0.0.1", socket.getLocalPort()), "g", "g")) {
        assertThatThrownBy(() -> other.get("overview")).isInstanceOf(ManagementUnreachable.class);
      }
      accepting.interrupt();
    }
  }

  // Some endpoints, such as purging a queue, answer 406 to an Accept that is only JSON.
  @Test
  void acceptsJsonButAlsoAnythingElse() {
    client.delete("queues/%2F/q/contents");

    assertThat(accept.get()).isEqualTo("application/json, */*");
  }
}
