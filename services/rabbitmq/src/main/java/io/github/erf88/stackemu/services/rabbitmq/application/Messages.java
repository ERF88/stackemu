package io.github.erf88.stackemu.services.rabbitmq.application;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.erf88.stackemu.services.rabbitmq.domain.Content;
import io.github.erf88.stackemu.services.rabbitmq.domain.MessageProperties;
import io.github.erf88.stackemu.services.rabbitmq.domain.OutgoingMessage;
import io.github.erf88.stackemu.services.rabbitmq.domain.PeekedMessage;
import io.github.erf88.stackemu.services.rabbitmq.domain.PublishResult;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Publishing messages and reading them without consuming, through the management API. */
public final class Messages {
  /** The largest payload the management API returns whole; longer ones are cut to this. */
  static final int TRUNCATE_AT = 50_000;

  private static final int MAX_COUNT = 100;
  private static final ObjectMapper JSON = new ObjectMapper();
  private static final TypeReference<Map<String, Object>> OBJECT = new TypeReference<>() {};

  private Messages() {}

  /** Refuses a header with no value, which has no meaning in AMQP; needs no broker. */
  public static void checkHeaders(OutgoingMessage m) {
    m.headers()
        .forEach(
            (name, value) -> {
              if (value == null) throw Names.invalid("Header " + name + " has no value");
            });
  }

  public static PublishResult publish(ManagementClient c, String exchange, OutgoingMessage m) {
    checkHeaders(m);
    Names.check(exchange);
    var properties = properties(m.properties());
    if (!m.headers().isEmpty()) properties.put("headers", m.headers());
    var answer =
        c.post(
            ExchangeOperations.path(exchange) + "/publish",
            Map.of(
                "properties",
                properties,
                "routing_key",
                m.routingKey(),
                "payload",
                m.payload(),
                "payload_encoding",
                "string"));
    return new PublishResult(answer.path("routed").asBoolean(false));
  }

  /**
   * Reads up to {@code count} messages, oldest first. The broker is asked to requeue them, so none
   * is removed; they come back flagged {@code redelivered} and possibly in another order.
   */
  public static List<PeekedMessage> peek(ManagementClient c, String queue, int count) {
    Names.check(queue);
    if (count < 1 || count > MAX_COUNT) throw Names.invalid("count must be between 1 and 100");
    var answer =
        c.post(
            QueueOperations.path(queue) + "/get",
            Map.of(
                "count",
                count,
                "ackmode",
                "ack_requeue_true",
                "encoding",
                "auto",
                "truncate",
                TRUNCATE_AT));
    var messages = new ArrayList<PeekedMessage>();
    for (var node : answer) messages.add(toPeeked(node));
    return messages;
  }

  /** The pure mapping of one message of the management API's answer. */
  public static PeekedMessage toPeeked(JsonNode node) {
    // a message without properties has "properties": [] instead of an object
    var all =
        node.path("properties").isObject()
            ? JSON.convertValue(node.get("properties"), OBJECT)
            : Map.<String, Object>of();
    var properties = new LinkedHashMap<>(all);
    var headers = properties.remove("headers");
    var bytes = node.path("payload_bytes").asLong(0);
    return new PeekedMessage(
        Names.exchange(node.path("exchange").asText()),
        node.path("routing_key").asText(),
        node.path("redelivered").asBoolean(false),
        new Content(
            node.path("payload").asText(), node.path("payload_encoding").asText().equals("base64")),
        bytes,
        bytes > TRUNCATE_AT,
        headers instanceof Map<?, ?> map ? JSON.convertValue(map, OBJECT) : Map.of(),
        properties);
  }

  private static Map<String, Object> properties(MessageProperties p) {
    var out = new LinkedHashMap<String, Object>();
    put(out, "content_type", p.contentType());
    put(out, "correlation_id", p.correlationId());
    put(out, "message_id", p.messageId());
    put(out, "reply_to", p.replyTo());
    if (p.persistent() != null) out.put("delivery_mode", p.persistent() ? 2 : 1);
    put(out, "expiration", p.expiration());
    put(out, "priority", p.priority());
    put(out, "type", p.type());
    put(out, "app_id", p.appId());
    return out;
  }

  private static void put(Map<String, Object> out, String key, Object value) {
    if (value != null) out.put(key, value);
  }
}
