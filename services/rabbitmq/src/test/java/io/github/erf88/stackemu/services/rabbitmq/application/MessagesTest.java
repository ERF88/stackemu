package io.github.erf88.stackemu.services.rabbitmq.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.rabbitmq.domain.Content;
import java.io.IOException;
import org.junit.jupiter.api.Test;

class MessagesTest {
  private static final ObjectMapper JSON = new ObjectMapper();

  /** The answer of RabbitMQ 4.4.2 to a peek, captured from a real broker. */
  private static JsonNode recorded(int index) throws IOException {
    try (var in = MessagesTest.class.getResourceAsStream("/peek-answer-4.4.2.json")) {
      return JSON.readTree(in).get(index);
    }
  }

  @Test
  void mapsAMessageWithPropertiesAndHeaders() throws IOException {
    var message = Messages.toPeeked(recorded(0));

    assertThat(message.exchange()).isEqualTo("orders");
    assertThat(message.routingKey()).isEqualTo("order.br.created");
    assertThat(message.redelivered()).isFalse();
    assertThat(message.payload()).isEqualTo(new Content("{\"id\":1}", false));
    assertThat(message.payloadBytes()).isEqualTo(8);
    assertThat(message.truncated()).isFalse();
    assertThat(message.headers()).containsEntry("x-n", 1).containsEntry("x-s", "a").hasSize(2);
    assertThat(message.properties())
        .containsEntry("delivery_mode", 2)
        .containsEntry("content_type", "application/json")
        .doesNotContainKey("headers")
        .hasSize(2);
  }

  @Test
  void emptyPropertiesArrayMeansNone() throws IOException {
    var message = Messages.toPeeked(recorded(1));

    assertThat(message.headers()).isEmpty();
    assertThat(message.properties()).isEmpty();
    assertThat(message.exchange()).isEqualTo("amq.default");
    assertThat(message.routingKey()).isEqualTo("orders.process");
  }

  @Test
  void base64PayloadIsFlagged() throws IOException {
    var message = Messages.toPeeked(recorded(1));

    assertThat(message.payload()).isEqualTo(new Content("/w==", true));
    assertThat(message.payloadBytes()).isEqualTo(1);
  }

  @Test
  void truncatedWhenLargerThanTheLimit() throws IOException {
    var node =
        JSON.readTree(
            "{\"payload\":\"abc\",\"payload_encoding\":\"string\",\"payload_bytes\":60000,"
                + "\"redelivered\":true,\"exchange\":\"x\",\"routing_key\":\"k\",\"properties\":{}}");
    var exactly =
        JSON.readTree(
            "{\"payload\":\"abc\",\"payload_encoding\":\"string\",\"payload_bytes\":50000,"
                + "\"redelivered\":false,\"exchange\":\"x\",\"routing_key\":\"k\",\"properties\":{}}");

    assertThat(Messages.toPeeked(node).truncated()).isTrue();
    assertThat(Messages.toPeeked(node).payloadBytes()).isEqualTo(60000);
    assertThat(Messages.toPeeked(node).redelivered()).isTrue();
    assertThat(Messages.toPeeked(exactly).truncated()).isFalse();
  }

  @Test
  void countOutsideTheLimitsIsRefusedBeforeCallingTheBroker() {
    for (var count : new int[] {0, -1, 101}) {
      assertThatThrownBy(() -> Messages.peek(null, "q", count))
          .isInstanceOfSatisfying(
              StackEmuProblem.class,
              problem -> {
                assertThat(problem.status()).isEqualTo(400);
                assertThat(problem.getMessage()).contains("count must be between 1 and 100");
              });
    }
  }
}
