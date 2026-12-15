package io.github.erf88.stackemu.services.rabbitmq.application;

import static io.github.erf88.stackemu.services.rabbitmq.application.ManagementClient.segment;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.rabbitmq.domain.BindingInfo;
import io.github.erf88.stackemu.services.rabbitmq.domain.NewQueue;
import io.github.erf88.stackemu.services.rabbitmq.domain.QueueDetails;
import io.github.erf88.stackemu.services.rabbitmq.domain.QueueSummary;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Queues, through the management API. */
public final class QueueOperations {
  private static final ObjectMapper JSON = new ObjectMapper();
  private static final Set<String> TYPES = Set.of("classic", "quorum");
  private static final String COLUMNS =
      "name,type,durable,messages_ready,messages_unacknowledged,consumers,"
          + "message_stats.publish_details.rate,message_stats.deliver_get_details.rate";

  private QueueOperations() {}

  public static List<QueueSummary> list(ManagementClient c) {
    var queues = new ArrayList<QueueSummary>();
    for (var node : c.get("queues/%2F?columns=" + COLUMNS)) queues.add(summary(node));
    queues.sort(Comparator.comparing(QueueSummary::name));
    return queues;
  }

  public static QueueDetails get(ManagementClient c, String name) {
    var node = c.get(path(name));
    var bindings = new ArrayList<BindingInfo>();
    for (var binding : c.get(path(name) + "/bindings")) {
      // the implicit binding from the default exchange is not the developer's doing
      if (binding.path("source").asText().isEmpty()) continue;
      bindings.add(Bindings.of(binding));
    }
    return new QueueDetails(
        summary(node),
        JSON.convertValue(node.path("arguments"), new TypeReference<Map<String, Object>>() {}),
        bindings);
  }

  public static QueueDetails create(ManagementClient c, NewQueue q) {
    Names.checkNew(q.name());
    if (!TYPES.contains(q.type())) throw Names.invalid("Queue type must be classic or quorum");
    if (Exists.queue(c, q.name())) {
      throw new StackEmuProblem("conflict", 409, "Queue " + q.name() + " already exists");
    }
    c.put(
        path(q.name()),
        Map.of("durable", q.durable(), "arguments", Map.of("x-queue-type", q.type())));
    return get(c, q.name());
  }

  public static void delete(ManagementClient c, String name) {
    c.delete(path(name));
  }

  /** Removes the ready messages; unacknowledged ones stay with their consumers. */
  public static void purge(ManagementClient c, String name) {
    c.delete(path(name) + "/contents");
  }

  static String path(String name) {
    return "queues/%2F/" + segment(name);
  }

  private static QueueSummary summary(JsonNode node) {
    var stats = node.path("message_stats");
    return new QueueSummary(
        node.path("name").asText(),
        node.path("type").asText("classic"),
        node.path("durable").asBoolean(true),
        node.path("messages_ready").asLong(0),
        node.path("messages_unacknowledged").asLong(0),
        node.path("consumers").asInt(0),
        stats.path("publish_details").path("rate").asDouble(0),
        stats.path("deliver_get_details").path("rate").asDouble(0));
  }
}
