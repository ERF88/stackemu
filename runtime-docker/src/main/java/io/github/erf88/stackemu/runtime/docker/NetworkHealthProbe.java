package io.github.erf88.stackemu.runtime.docker;

import io.github.erf88.stackemu.core.module.Endpoint;
import io.github.erf88.stackemu.core.module.HealthCheck;
import io.github.erf88.stackemu.core.runtime.HealthProbe;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/** Checks services over the network: HTTP answers below 500, or an open TCP port. */
public final class NetworkHealthProbe implements HealthProbe {
  private static final Duration TIMEOUT = Duration.ofSeconds(2);
  private final HttpClient http;

  public NetworkHealthProbe(HttpClient http) {
    this.http = http;
  }

  @Override
  public boolean isHealthy(HealthCheck check, Endpoint endpoint) {
    return switch (check) {
      case HealthCheck.HttpCheck httpCheck -> httpHealthy(endpoint, httpCheck.path());
      case HealthCheck.TcpCheck tcp -> tcpOpen(endpoint);
    };
  }

  private boolean httpHealthy(Endpoint endpoint, String path) {
    var request =
        HttpRequest.newBuilder(
                URI.create("http://" + endpoint.host() + ":" + endpoint.port() + path))
            .timeout(TIMEOUT)
            .GET()
            .build();
    try {
      return http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode() < 500;
    } catch (IOException e) {
      return false;
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      return false;
    }
  }

  private static boolean tcpOpen(Endpoint endpoint) {
    try (var socket = new Socket()) {
      socket.connect(
          new InetSocketAddress(endpoint.host(), endpoint.port()), (int) TIMEOUT.toMillis());
      return true;
    } catch (IOException e) {
      return false;
    }
  }
}
