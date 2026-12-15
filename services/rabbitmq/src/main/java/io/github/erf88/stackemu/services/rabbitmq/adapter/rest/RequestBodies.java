package io.github.erf88.stackemu.services.rabbitmq.adapter.rest;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;

/** Refuses a POST that arrived without its JSON body. */
final class RequestBodies {
  private RequestBodies() {}

  /** The body, or 400 {@code invalid-request}; call before anything that talks to RabbitMQ. */
  static <T> T required(T body) {
    if (body == null) {
      throw new StackEmuProblem("invalid-request", 400, "A request body is required");
    }
    return body;
  }
}
