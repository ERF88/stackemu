package io.github.erf88.stackemu.services.rabbitmq.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** An exchange to declare; {@code type} is direct, fanout, topic or headers. */
@Schema(name = "NewRabbitExchange")
public record NewExchange(@Schema(required = true) String name, String type, Boolean durable) {
  public NewExchange {
    type = type == null ? "direct" : type;
    durable = durable == null ? Boolean.TRUE : durable;
  }
}
