package io.github.erf88.stackemu.services.rabbitmq.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** How many messages to read, 1 to 100; 10 when left out. */
@Schema(name = "RabbitPeekRequest")
public record PeekRequest(Integer count) {
  public static final int DEFAULT_COUNT = 10;

  public PeekRequest {
    count = count == null ? DEFAULT_COUNT : count;
  }
}
