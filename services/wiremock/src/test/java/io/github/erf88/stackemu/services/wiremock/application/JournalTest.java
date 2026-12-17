package io.github.erf88.stackemu.services.wiremock.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.erf88.stackemu.services.wiremock.domain.Header;
import java.io.IOException;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class JournalTest {
  private static final ObjectMapper JSON = new ObjectMapper();

  private static JsonNode json(String text) {
    try {
      return JSON.readTree(text);
    } catch (IOException e) {
      throw new IllegalArgumentException(e);
    }
  }

  private static JsonNode entry(boolean matched, String requestBody, String responseBody) {
    return json(
        """
        {"id":"r1",
         "request":{"url":"/orders?x=1","method":"POST","loggedDate":1765843200123,
           "headers":{"Accept":"*/*","X-Multi":["a","b"]}%s},
         "response":{"status":201,"headers":{"Content-Type":"text/plain"}%s},
         "wasMatched":%s,
         "stubMapping":{"id":"m1"}}
        """
            .formatted(requestBody, responseBody, matched));
  }

  @Test
  void summarizesAMatchedRequest() {
    var summary = Journal.summarize(entry(true, "", ""));
    assertThat(summary.id()).isEqualTo("r1");
    assertThat(summary.loggedAt()).isEqualTo(Instant.ofEpochMilli(1765843200123L));
    assertThat(summary.method()).isEqualTo("POST");
    assertThat(summary.url()).isEqualTo("/orders?x=1");
    assertThat(summary.status()).isEqualTo(201);
    assertThat(summary.matched()).isTrue();
    assertThat(summary.mockId()).isEqualTo("m1");
  }

  @Test
  void anUnmatchedRequestHasNoMockId() {
    var summary = Journal.summarize(entry(false, "", ""));
    assertThat(summary.matched()).isFalse();
    assertThat(summary.mockId()).isNull();
  }

  @Test
  void binaryBodiesArriveAsBase64() {
    var message = json("{\"body\":\"\\ufffdPNG\\u0000\\ufffd\",\"bodyAsBase64\":\"iVBORwD/\"}");
    var content = Journal.content(message);
    assertThat(content.base64()).isTrue();
    assertThat(content.text()).isEqualTo("iVBORwD/");
  }

  @Test
  void textBodiesArriveAsText() {
    var content = Journal.content(json("{\"body\":\"olá\",\"bodyAsBase64\":\"b2zDoQ==\"}"));
    assertThat(content.base64()).isFalse();
    assertThat(content.text()).isEqualTo("olá");
  }

  @Test
  void emptyBodiesAreNull() {
    assertThat(Journal.content(json("{}"))).isNull();
    assertThat(Journal.content(json("{\"body\":\"\",\"bodyAsBase64\":\"\"}"))).isNull();
    var details = Journal.details(entry(true, "", ""));
    assertThat(details.requestBody()).isNull();
    assertThat(details.responseBody()).isNull();
  }

  @Test
  void arrayHeaderValuesBecomeOneHeaderEach() {
    var details = Journal.details(entry(true, "", ""));
    assertThat(details.requestHeaders())
        .containsExactly(
            new Header("Accept", "*/*"), new Header("X-Multi", "a"), new Header("X-Multi", "b"));
    assertThat(details.responseHeaders()).containsExactly(new Header("Content-Type", "text/plain"));
  }
}
