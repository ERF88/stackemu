package io.github.erf88.stackemu.services.rabbitmq.application;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import java.nio.charset.StandardCharsets;

/**
 * Rules for queue and exchange names shared by {@link QueueOperations} and {@link
 * ExchangeOperations}.
 */
final class Names {
  /** How StackEmu and the management API call the default exchange, whose real name is empty. */
  static final String DEFAULT_EXCHANGE = "amq.default";

  private static final String RESERVED = "Names starting with amq. are reserved by RabbitMQ";

  private Names() {}

  /** Refuses a name RabbitMQ would reject: empty, over 255 bytes, or reserved by the broker. */
  static void checkNew(String name) {
    check(name);
    if (name.startsWith("amq.")) throw invalid(RESERVED);
  }

  static void check(String name) {
    if (name == null || name.isEmpty()) throw invalid("A name is required");
    if (name.getBytes(StandardCharsets.UTF_8).length > 255) {
      throw invalid("A name is at most 255 bytes");
    }
  }

  static void checkNotReserved(String name) {
    if (name.startsWith("amq.")) throw invalid(RESERVED);
  }

  /** The name as the console shows it: the default exchange's empty name becomes amq.default. */
  static String exchange(String name) {
    return name.isEmpty() ? DEFAULT_EXCHANGE : name;
  }

  static StackEmuProblem invalid(String detail) {
    return new StackEmuProblem("invalid-request", 400, detail);
  }
}
