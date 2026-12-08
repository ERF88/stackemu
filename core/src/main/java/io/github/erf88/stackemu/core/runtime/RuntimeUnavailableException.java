package io.github.erf88.stackemu.core.runtime;

/** The container engine cannot be reached; the message says how to fix it. */
public final class RuntimeUnavailableException extends RuntimeException {
  public RuntimeUnavailableException(String detail) {
    super(detail);
  }
}
