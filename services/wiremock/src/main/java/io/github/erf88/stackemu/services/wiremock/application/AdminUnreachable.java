package io.github.erf88.stackemu.services.wiremock.application;

import java.io.IOException;

/** The admin API could not be reached, did not answer in time, or dropped the connection. */
public class AdminUnreachable extends RuntimeException {
  public AdminUnreachable(IOException cause) {
    super(cause.getMessage() == null ? cause.toString() : cause.getMessage(), cause);
  }
}
