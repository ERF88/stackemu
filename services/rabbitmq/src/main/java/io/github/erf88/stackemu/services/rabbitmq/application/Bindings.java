package io.github.erf88.stackemu.services.rabbitmq.application;

import com.fasterxml.jackson.databind.JsonNode;
import io.github.erf88.stackemu.services.rabbitmq.domain.BindingInfo;

/** Reads bindings as the management API answers them. */
final class Bindings {
  private Bindings() {}

  /** The destination goes in {@code queue}, whether it is a queue or another exchange. */
  static BindingInfo of(JsonNode binding) {
    return new BindingInfo(
        Names.exchange(binding.path("source").asText()),
        binding.path("destination").asText(),
        binding.path("routing_key").asText(),
        binding.path("properties_key").asText());
  }
}
