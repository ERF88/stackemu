package io.github.erf88.stackemu.services.wiremock.application;

import com.fasterxml.jackson.databind.JsonNode;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.wiremock.domain.Content;
import io.github.erf88.stackemu.services.wiremock.domain.Header;
import io.github.erf88.stackemu.services.wiremock.domain.RequestDetails;
import io.github.erf88.stackemu.services.wiremock.domain.RequestSummary;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;

/** The request journal through the admin API. */
public final class Journal {
  private Journal() {}

  public static RequestSummary summarize(JsonNode entry) {
    var request = entry.path("request");
    var matched = entry.path("wasMatched").asBoolean(false);
    var mockId = entry.path("stubMapping").path("id");
    return new RequestSummary(
        entry.path("id").asText(),
        Instant.ofEpochMilli(request.path("loggedDate").asLong()),
        request.path("method").asText(),
        request.path("url").asText(),
        entry.path("response").path("status").asInt(),
        matched,
        matched && mockId.isTextual() ? mockId.asText() : null);
  }

  public static RequestDetails details(JsonNode entry) {
    var request = entry.path("request");
    var response = entry.path("response");
    return new RequestDetails(
        summarize(entry),
        headers(request.path("headers")),
        content(request),
        headers(response.path("headers")),
        content(response));
  }

  /**
   * The body of a request or response, or null when empty. It is text when {@code bodyAsBase64}
   * decodes as UTF-8, else base64: {@code body} is a lossy string for binary bodies.
   */
  public static Content content(JsonNode message) {
    var encoded = message.path("bodyAsBase64").asText("");
    if (encoded.isEmpty()) {
      var text = message.path("body").asText("");
      return text.isEmpty() ? null : new Content(text, false);
    }
    try {
      var bytes = Base64.getDecoder().decode(encoded);
      var text =
          StandardCharsets.UTF_8
              .newDecoder()
              .onMalformedInput(CodingErrorAction.REPORT)
              .onUnmappableCharacter(CodingErrorAction.REPORT)
              .decode(ByteBuffer.wrap(bytes))
              .toString();
      return new Content(text, false);
    } catch (CharacterCodingException | IllegalArgumentException e) {
      return new Content(encoded, true);
    }
  }

  public static RequestDetails get(AdminClient c, String id) {
    try {
      return details(c.get("requests/" + AdminClient.segment(id)));
    } catch (AdminException e) {
      if (e.status() != 404) throw e;
      throw new StackEmuProblem("not-found", 404, "Request " + id + " is no longer in the journal");
    }
  }

  public static void clear(AdminClient c) {
    c.delete("requests");
  }

  private static List<Header> headers(JsonNode headers) {
    var out = new ArrayList<Header>();
    headers
        .properties()
        .forEach(
            header -> {
              var value = header.getValue();
              if (value.isArray())
                value.forEach(v -> out.add(new Header(header.getKey(), v.asText())));
              else out.add(new Header(header.getKey(), value.asText()));
            });
    return out;
  }
}
