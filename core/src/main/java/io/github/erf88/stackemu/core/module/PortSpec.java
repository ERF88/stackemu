package io.github.erf88.stackemu.core.module;

/**
 * A named container port and the host port it is published on by default. {@code networkPort} is
 * where StackEmu and other containers on the project network reach the service; it need not be
 * published.
 */
public record PortSpec(String name, int containerPort, int defaultHostPort, int networkPort) {
  public PortSpec(String name, int containerPort, int defaultHostPort) {
    this(name, containerPort, defaultHostPort, containerPort);
  }
}
