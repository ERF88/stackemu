package io.github.erf88.stackemu.services.rabbitmq.application;

import java.io.IOException;

/** The management API could not be reached, or did not answer in time. */
public class ManagementUnreachable extends RuntimeException {
  public ManagementUnreachable(IOException cause) {
    super(cause.getMessage() == null ? cause.toString() : cause.getMessage(), cause);
  }
}
