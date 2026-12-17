package io.github.erf88.stackemu.services.wiremock.application;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.NullNode;
import io.github.erf88.stackemu.core.module.Endpoint;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/**
 * Calls WireMock's admin API. Paths are relative to {@code /__admin/} and must already be
 * percent-encoded, with {@link #segment} for names.
 */
public final class AdminClient implements AutoCloseable {
  private static final ObjectMapper JSON = new ObjectMapper();
  private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(10);
  private static final String UNRESERVED =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";

  private final HttpClient http;
  private final String base;

  private AdminClient(HttpClient http, String base) {
    this.http = http;
    this.base = base;
  }

  public static AdminClient connect(Endpoint http) {
    var client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    return new AdminClient(client, "http://" + http.host() + ":" + http.port() + "/__admin/");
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

  public JsonNode post(String path, JsonNode body) {
    return send(request(path).header("Content-Type", "application/json").POST(json(body)));
  }

  public JsonNode put(String path, JsonNode body) {
    return send(request(path).header("Content-Type", "application/json").PUT(json(body)));
  }

  /** Uploads raw bytes, as for a body file. */
  public void putBytes(String path, byte[] body) {
    send(
        request(path)
            .header("Content-Type", "application/octet-stream")
            .PUT(BodyPublishers.ofByteArray(body)));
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
        .header("Accept", "application/json, */*");
  }

  private static HttpRequest.BodyPublisher json(JsonNode body) {
    try {
      return BodyPublishers.ofString(JSON.writeValueAsString(body));
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  private JsonNode send(HttpRequest.Builder request) {
    HttpResponse<String> response;
    try {
      response = http.send(request.build(), BodyHandlers.ofString());
    } catch (IOException e) {
      throw new AdminUnreachable(e);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new IllegalStateException("Interrupted while calling WireMock", e);
    }
    var status = response.statusCode();
    var text = response.body();
    var body = parse(text);
    if (status / 100 != 2) throw new AdminException(status, reason(status, body), body);
    return body == null ? NullNode.getInstance() : body;
  }

  /** The parsed answer, or null when it is empty or not JSON. */
  private static JsonNode parse(String text) {
    if (text == null || text.isBlank()) return null;
    try {
      return JSON.readTree(text);
    } catch (IOException e) {
      return null;
    }
  }

  private static String reason(int status, JsonNode body) {
    if (body != null) {
      var detail = body.path("errors").path(0).path("detail");
      if (detail.isTextual() && !detail.asText().isBlank()) return detail.asText();
    }
    return "HTTP " + status;
  }
}
