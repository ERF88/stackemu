package io.github.erf88.stackemu.services.rabbitmq.application;

import java.io.IOException;

/** The management API could not be reached, did not answer in time, or dropped the connection. */
public class ManagementUnreachable extends RuntimeException {
  public ManagementUnreachable(IOException cause) {
    super(cause.getMessage() == null ? cause.toString() : cause.getMessage(), cause);
  }
}
