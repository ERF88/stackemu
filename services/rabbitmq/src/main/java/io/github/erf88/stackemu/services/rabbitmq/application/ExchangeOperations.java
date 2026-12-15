package io.github.erf88.stackemu.services.rabbitmq.application;

import static io.github.erf88.stackemu.services.rabbitmq.application.ManagementClient.segment;

import com.fasterxml.jackson.databind.JsonNode;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.rabbitmq.domain.BindingInfo;
import io.github.erf88.stackemu.services.rabbitmq.domain.ExchangeDetails;
import io.github.erf88.stackemu.services.rabbitmq.domain.ExchangeSummary;
import io.github.erf88.stackemu.services.rabbitmq.domain.NewBinding;
import io.github.erf88.stackemu.services.rabbitmq.domain.NewExchange;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Exchanges and their bindings, through the management API. */
public final class ExchangeOperations {
  private static final Set<String> TYPES = Set.of("direct", "fanout", "topic", "headers");

  private ExchangeOperations() {}

  /** Without internal exchanges; the default exchange is listed as {@code amq.default}. */
  public static List<ExchangeSummary> list(ManagementClient c) {
    var exchanges = new ArrayList<ExchangeSummary>();
    for (var node : c.get("exchanges/%2F?columns=name,type,durable,internal")) {
      if (!node.path("internal").asBoolean(false)) exchanges.add(summary(node));
    }
    exchanges.sort(Comparator.comparing(ExchangeSummary::name));
    return exchanges;
  }

  public static ExchangeDetails get(ManagementClient c, String name) {
    var node = c.get(path(name));
    // the default exchange has an implicit binding for every queue: nothing to show
    var bindings =
        name.equals(Names.DEFAULT_EXCHANGE) ? List.<BindingInfo>of() : sourceBindings(c, name);
    return new ExchangeDetails(
        summary(node),
        node.path("message_stats").path("publish_in_details").path("rate").asDouble(0),
        bindings);
  }

  public static ExchangeDetails create(ManagementClient c, NewExchange x) {
    Names.checkNew(x.name());
    if (!TYPES.contains(x.type())) {
      throw Names.invalid("Exchange type must be direct, fanout, topic or headers");
    }
    if (Exists.exchange(c, x.name())) {
      throw new StackEmuProblem("conflict", 409, "Exchange " + x.name() + " already exists");
    }
    c.put(path(x.name()), Map.of("type", x.type(), "durable", x.durable()));
    return get(c, x.name());
  }

  public static void delete(ManagementClient c, String name) {
    Names.check(name);
    Names.checkNotReserved(name);
    c.delete(path(name));
  }

  public static BindingInfo bind(ManagementClient c, NewBinding b) {
    checkBindable(b.exchange(), b.queue());
    var between = between(b.exchange(), b.queue());
    c.post(between, Map.of("routing_key", b.routingKey()));
    for (var binding : c.get(between)) {
      if (binding.path("routing_key").asText().equals(b.routingKey())
          && binding.path("arguments").isEmpty()) {
        return Bindings.of(binding);
      }
    }
    throw new IllegalStateException("RabbitMQ did not list the binding it just created");
  }

  public static void unbind(
      ManagementClient c, String exchange, String queue, String propertiesKey) {
    checkBindable(exchange, queue);
    if (propertiesKey == null || propertiesKey.isEmpty()) {
      throw Names.invalid("propertiesKey is required");
    }
    c.delete(between(exchange, queue) + "/" + segment(propertiesKey));
  }

  static String path(String name) {
    return "exchanges/%2F/" + segment(name);
  }

  private static String between(String exchange, String queue) {
    return "bindings/%2F/e/" + segment(exchange) + "/q/" + segment(queue);
  }

  private static void checkBindable(String exchange, String queue) {
    Names.check(exchange);
    Names.check(queue);
    if (exchange.equals(Names.DEFAULT_EXCHANGE) || queue.equals(Names.DEFAULT_EXCHANGE)) {
      throw Names.invalid("The default exchange cannot be bound");
    }
  }

  private static List<BindingInfo> sourceBindings(ManagementClient c, String name) {
    var bindings = new ArrayList<BindingInfo>();
    for (JsonNode binding : c.get(path(name) + "/bindings/source")) {
      bindings.add(Bindings.of(binding));
    }
    return bindings;
  }

  private static ExchangeSummary summary(JsonNode node) {
    return new ExchangeSummary(
        Names.exchange(node.path("name").asText()),
        node.path("type").asText(),
        node.path("durable").asBoolean(true));
  }
}
