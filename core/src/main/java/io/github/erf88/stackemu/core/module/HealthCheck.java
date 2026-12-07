package io.github.erf88.stackemu.core.module;

import java.time.Duration;

/** How to tell that a service is ready, and how long it may take to get there. */
public sealed interface HealthCheck {
  Duration startTimeout();

  /** Healthy when an HTTP request to {@code path} on the named port answers below 500. */
  record HttpCheck(String portName, String path, Duration startTimeout) implements HealthCheck {}

  /** Healthy when a TCP connection to the named port succeeds. */
  record TcpCheck(String portName, Duration startTimeout) implements HealthCheck {}
}
