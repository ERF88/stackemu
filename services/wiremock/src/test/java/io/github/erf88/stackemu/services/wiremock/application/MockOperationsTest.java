package io.github.erf88.stackemu.services.wiremock.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import org.junit.jupiter.api.Test;

class MockOperationsTest {
  private static final ObjectMapper JSON = new ObjectMapper();

  private static JsonNode json(String text) {
    try {
      return JSON.readTree(text);
    } catch (IOException e) {
      throw new IllegalArgumentException(e);
    }
  }

  @Test
  void summarizesEachUrlKind() {
    for (var kind : new String[] {"url", "urlPath", "urlPattern", "urlPathPattern"}) {
      var summary =
          MockOperations.summarize(
              json("{\"id\":\"a\",\"request\":{\"method\":\"GET\",\"" + kind + "\":\"/x\"}}"));
      assertThat(summary.urlKind()).isEqualTo(kind);
      assertThat(summary.url()).isEqualTo("/x");
    }
    var none = MockOperations.summarize(json("{\"id\":\"a\",\"request\":{\"method\":\"GET\"}}"));
    assertThat(none.urlKind()).isEqualTo("any");
    assertThat(none.url()).isEmpty();
  }

  @Test
  void defaultsMethodAndStatus() {
    var summary = MockOperations.summarize(json("{\"id\":\"a\",\"request\":{\"url\":\"/x\"}}"));
    assertThat(summary.method()).isEqualTo("ANY");
    assertThat(summary.status()).isEqualTo(200);
    assertThat(summary.name()).isNull();
    var named =
        MockOperations.summarize(
            json("{\"id\":\"a\",\"name\":\"Hi\",\"request\":{},\"response\":{\"status\":404}}"));
    assertThat(named.name()).isEqualTo("Hi");
    assertThat(named.status()).isEqualTo(404);
  }

  @Test
  void fromFolderFollowsTheMetadata() {
    assertThat(
            MockOperations.summarize(
                    json(
                        "{\"id\":\"a\",\"metadata\":{\"stackemu\":{\"source\":\"mappings/a.json\"}}}"))
                .fromFolder())
        .isTrue();
    assertThat(
            MockOperations.summarize(json("{\"id\":\"a\",\"metadata\":{\"team\":\"x\"}}"))
                .fromFolder())
        .isFalse();
    assertThat(MockOperations.summarize(json("{\"id\":\"a\"}")).fromFolder()).isFalse();
  }

  @Test
  void exportDropsStackEmuFields() {
    var out =
        MockOperations.forExport(
            json(
                "{\"id\":\"a\",\"uuid\":\"a\",\"persistent\":true,"
                    + "\"metadata\":{\"team\":\"x\",\"stackemu\":{\"source\":\"s\"}}}"));
    assertThat(out.has("uuid")).isFalse();
    assertThat(out.has("persistent")).isFalse();
    assertThat(out.path("metadata").has("stackemu")).isFalse();
    assertThat(out.path("metadata").path("team").asText()).isEqualTo("x");
    assertThat(out.path("id").asText()).isEqualTo("a");

    var bare =
        MockOperations.forExport(
            json("{\"id\":\"a\",\"metadata\":{\"stackemu\":{\"source\":\"s\"}}}"));
    assertThat(bare.has("metadata")).isFalse();
  }
}
