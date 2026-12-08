package io.github.erf88.stackemu.core.testing;

import io.github.erf88.stackemu.core.event.EventSink;
import io.github.erf88.stackemu.core.event.PlatformEvent;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/** Keeps every published event. */
public final class RecordingEventSink implements EventSink {
  private final List<PlatformEvent> events = new CopyOnWriteArrayList<>();

  public List<PlatformEvent> events() {
    return events;
  }

  @Override
  public void publish(PlatformEvent event) {
    events.add(event);
  }
}
