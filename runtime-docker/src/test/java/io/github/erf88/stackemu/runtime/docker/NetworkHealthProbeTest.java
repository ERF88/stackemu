package io.github.erf88.stackemu.runtime.docker;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpServer;
import io.github.erf88.stackemu.core.module.Endpoint;
import io.github.erf88.stackemu.core.module.HealthCheck;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.http.HttpClient;
import java.time.Duration;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

class NetworkHealthProbeTest {
  private final NetworkHealthProbe probe = new NetworkHealthProbe(HttpClient.newHttpClient());
  private HttpServer server;

  private Endpoint serve(int status) throws IOException {
    server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    server.createContext(
        "/",
        exchange -> {
          exchange.sendResponseHeaders(status, -1);
          exchange.close();
        });
    server.start();
    return new Endpoint("127.0.0.1", server.getAddress().getPort());
  }

  private static HealthCheck http() {
    return new HealthCheck.HttpCheck("http", "/", Duration.ofSeconds(5));
  }

  @AfterEach
  void stop() {
    if (server != null) server.stop(0);
  }

  @Test
  void http200IsHealthy() throws IOException {
    assertThat(probe.isHealthy(http(), serve(200))).isTrue();
  }

  @Test
  void http404IsHealthy() throws IOException {
    assertThat(probe.isHealthy(http(), serve(404))).isTrue();
  }

  @Test
  void http503IsUnhealthy() throws IOException {
    assertThat(probe.isHealthy(http(), serve(503))).isFalse();
  }

  @Test
  void closedPortIsUnhealthy() throws IOException {
    int port;
    try (var socket = new ServerSocket(0)) {
      port = socket.getLocalPort();
    }
    assertThat(probe.isHealthy(http(), new Endpoint("127.0.0.1", port))).isFalse();
  }

  @Test
  void tcpOpenPortIsHealthy() throws IOException {
    try (var socket = new ServerSocket(0)) {
      var check = new HealthCheck.TcpCheck("main", Duration.ofSeconds(5));
      assertThat(probe.isHealthy(check, new Endpoint("127.0.0.1", socket.getLocalPort()))).isTrue();
    }
  }
}
