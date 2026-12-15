package io.github.erf88.stackemu.services.rabbitmq.domain;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/** Copies for record fields: the management API may answer JSON null as a value. */
final class Maps {
  private Maps() {}

  /** An unmodifiable copy that, unlike {@code Map.copyOf}, accepts null values. */
  static <V> Map<String, V> copy(Map<String, V> map) {
    return map == null ? Map.of() : Collections.unmodifiableMap(new LinkedHashMap<>(map));
  }
}
