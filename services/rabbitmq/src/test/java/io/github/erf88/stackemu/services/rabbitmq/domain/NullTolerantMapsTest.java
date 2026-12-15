package io.github.erf88.stackemu.services.rabbitmq.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;

class NullTolerantMapsTest {
  @Test
  void queueArgumentsKeepNullValues() {
    var arguments = new HashMap<String, Object>();
    arguments.put("x-message-ttl", null);
    arguments.put("x-queue-type", "classic");

    var details = new QueueDetails(null, arguments, null);

    assertThat(details.arguments())
        .containsEntry("x-message-ttl", null)
        .containsEntry("x-queue-type", "classic");
    assertThatThrownBy(() -> details.arguments().put("a", "b"))
        .isInstanceOf(UnsupportedOperationException.class);
    arguments.put("later", 1);
    assertThat(details.arguments()).doesNotContainKey("later");
  }

  @Test
  void peekedHeadersAndPropertiesKeepNullValues() {
    var headers = new HashMap<String, Object>();
    headers.put("trace", null);
    var properties = new HashMap<String, Object>();
    properties.put("app_id", null);

    var message =
        new PeekedMessage("x", "k", false, new Content("p", false), 1, false, headers, properties);

    assertThat(message.headers()).containsEntry("trace", null);
    assertThat(message.properties()).containsEntry("app_id", null);
    assertThat(new PeekedMessage("x", "k", false, null, 0, false, null, null).headers()).isEmpty();
    assertThat(Map.copyOf(Map.of())).isEmpty();
  }
}
