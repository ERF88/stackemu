package io.github.erf88.stackemu.services.wiremock.application;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * The admin API answered with an error status. {@code reason} is the first error's detail, else the
 * status line; {@code body} is the parsed answer, or null when it was empty or not JSON.
 */
public class AdminException extends RuntimeException {
  private final int status;
  private final String reason;
  private final JsonNode body;

  public AdminException(int status, String reason, JsonNode body) {
    super(reason);
    this.status = status;
    this.reason = reason;
    this.body = body;
  }

  public int status() {
    return status;
  }

  public String reason() {
    return reason;
  }

  public JsonNode body() {
    return body;
  }
}
