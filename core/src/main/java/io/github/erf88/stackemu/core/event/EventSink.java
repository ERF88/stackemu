package io.github.erf88.stackemu.core.event;

/** Receives platform events. */
@FunctionalInterface
public interface EventSink {
  void publish(PlatformEvent event);
}
