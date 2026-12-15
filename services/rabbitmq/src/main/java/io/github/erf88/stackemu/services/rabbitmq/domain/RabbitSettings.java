package io.github.erf88.stackemu.services.rabbitmq.domain;

import java.util.List;

/** The {@code services.rabbitmq} section of stackemu.yaml. */
public record RabbitSettings(List<ExchangeDecl> exchanges, List<QueueDecl> queues) {
  public RabbitSettings {
    exchanges = exchanges == null ? List.of() : List.copyOf(exchanges);
    queues = queues == null ? List.of() : List.copyOf(queues);
  }

  public record ExchangeDecl(String name, String type) {
    public ExchangeDecl {
      type = type == null ? "direct" : type;
    }
  }

  public record QueueDecl(String name, String type, List<BindingDecl> bindings) {
    public QueueDecl {
      type = type == null ? "classic" : type;
      bindings = bindings == null ? List.of() : List.copyOf(bindings);
    }
  }

  public record BindingDecl(String exchange, String routingKey) {
    public BindingDecl {
      routingKey = routingKey == null ? "" : routingKey;
    }
  }
}
