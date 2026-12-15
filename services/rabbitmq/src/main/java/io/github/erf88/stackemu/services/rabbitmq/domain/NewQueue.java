package io.github.erf88.stackemu.services.rabbitmq.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/**
 * A queue to declare; {@code type} is classic (default) or quorum, {@code durable} defaults to
 * true.
 */
@Schema(name = "NewRabbitQueue")
public record NewQueue(@Schema(required = true) String name, String type, Boolean durable) {
  public NewQueue {
    type = type == null ? "classic" : type;
    durable = durable == null ? Boolean.TRUE : durable;
  }
}
