package io.github.erf88.stackemu.core.module;

/**
 * A named container port and the host port it is published on by default. {@code networkPort} is
 * where StackEmu and other containers on the project network reach the service; it need not be
 * published. A host port of 0 means the port is never published: it is reachable only on the
 * project network.
 */
public record PortSpec(String name, int containerPort, int defaultHostPort, int networkPort) {
  public PortSpec(String name, int containerPort, int defaultHostPort) {
    this(name, containerPort, defaultHostPort, containerPort);
  }

  /** A port that lives only on the project network. */
  public static PortSpec unpublished(String name, int containerPort) {
    return new PortSpec(name, containerPort, 0, containerPort);
  }

  public boolean published() {
    return defaultHostPort > 0;
  }
}
