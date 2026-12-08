package io.github.erf88.stackemu.core.runtime;

/** A host port is already taken by another process or container. */
public final class PortInUseException extends RuntimeException {
  private final int port;

  public PortInUseException(int port) {
    super("host port " + port + " is already in use");
    this.port = port;
  }

  public int port() {
    return port;
  }
}
