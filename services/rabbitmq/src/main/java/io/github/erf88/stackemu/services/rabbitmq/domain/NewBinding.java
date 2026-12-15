package io.github.erf88.stackemu.services.rabbitmq.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "NewRabbitBinding")
public record NewBinding(
    @Schema(required = true) String exchange,
    @Schema(required = true) String queue,
    String routingKey) {
  public NewBinding {
    routingKey = routingKey == null ? "" : routingKey;
  }
}
