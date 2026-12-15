package io.github.erf88.stackemu.services.rabbitmq.application;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.NullNode;
import io.github.erf88.stackemu.core.module.Endpoint;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.ConnectException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;

/**
 * Calls RabbitMQ's management HTTP API. Paths are relative to {@code /api/} and must already be
 * percent-encoded, with {@link #segment} for names.
 */
public final class ManagementClient implements AutoCloseable {
  private static final ObjectMapper JSON = new ObjectMapper();
  private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(10);
  private static final String UNRESERVED =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";

  private final HttpClient http;
  private final String base;
  private final String authorization;

  private ManagementClient(HttpClient http, String base, String authorization) {
    this.http = http;
    this.base = base;
    this.authorization = authorization;
  }

  public static ManagementClient connect(Endpoint management, String user, String password) {
    var http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    var credentials = (user + ":" + password).getBytes(StandardCharsets.UTF_8);
    return new ManagementClient(
        http,
        "http://" + management.host() + ":" + management.port() + "/api/",
        "Basic " + Base64.getEncoder().encodeToString(credentials));
  }

  /** Percent-encodes a name as one path segment: {@code /} becomes %2F, a space %20. */
  public static String segment(String name) {
    var out = new StringBuilder();
    for (var b : name.getBytes(StandardCharsets.UTF_8)) {
      if (UNRESERVED.indexOf(b) >= 0) out.append((char) b);
      else out.append('%').append("%02X".formatted(b & 0xff));
    }
    return out.toString();
  }

  public JsonNode get(String path) {
    return send(request(path).GET());
  }

  public JsonNode put(String path, Object body) {
    return send(request(path).PUT(json(body)));
  }

  public JsonNode post(String path, Object body) {
    return send(request(path).POST(json(body)));
  }

  public void delete(String path) {
    send(request(path).DELETE());
  }

  @Override
  public void close() {
    http.close();
  }

  private HttpRequest.Builder request(String path) {
    return HttpRequest.newBuilder(URI.create(base + path))
        .timeout(REQUEST_TIMEOUT)
        .header("Authorization", authorization)
        .header("Accept", "application/json");
  }

  private static HttpRequest.BodyPublisher json(Object body) {
    try {
      return BodyPublishers.ofString(JSON.writeValueAsString(body));
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  private JsonNode send(HttpRequest.Builder request) {
    HttpResponse<String> response;
    try {
      response = http.send(withJson(request).build(), BodyHandlers.ofString());
    } catch (ConnectException | HttpTimeoutException e) {
      throw new ManagementUnreachable(e);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new IllegalStateException("Interrupted while calling RabbitMQ", e);
    }
    var status = response.statusCode();
    var text = response.body();
    if (status / 100 != 2) throw new ManagementException(status, reason(status, text));
    return text.isBlank() ? NullNode.getInstance() : parse(text);
  }

  private static HttpRequest.Builder withJson(HttpRequest.Builder request) {
    return request.header("Content-Type", "application/json");
  }

  private static JsonNode parse(String text) {
    try {
      return JSON.readTree(text);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  private static String reason(int status, String body) {
    try {
      var reason = JSON.readTree(body).path("reason");
      if (reason.isTextual() && !reason.asText().isBlank()) return reason.asText();
    } catch (IOException ignored) {
      // not JSON: fall back to the status line
    }
    return "HTTP " + status;
  }
}
