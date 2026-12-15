package io.github.erf88.stackemu.services.rabbitmq.application;

/** The management API answered with an error status; {@code reason} is RabbitMQ's own wording. */
public class ManagementException extends RuntimeException {
  private final int status;
  private final String reason;

  public ManagementException(int status, String reason) {
    super(reason);
    this.status = status;
    this.reason = reason;
  }

  public int status() {
    return status;
  }

  public String reason() {
    return reason;
  }
}
