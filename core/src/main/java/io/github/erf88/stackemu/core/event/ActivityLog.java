package io.github.erf88.stackemu.core.event;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;

/** Keeps the latest activities, newest first, and passes every event on. */
public final class ActivityLog implements EventSink {
  private final EventSink downstream;
  private final int capacity;
  private final Deque<Activity> recent = new ArrayDeque<>();

  public ActivityLog(EventSink downstream, int capacity) {
    this.downstream = downstream;
    this.capacity = capacity;
  }

  @Override
  public void publish(PlatformEvent event) {
    if (event instanceof PlatformEvent.ActivityRecorded(var activity)) {
      synchronized (recent) {
        recent.addFirst(activity);
        while (recent.size() > capacity) recent.removeLast();
      }
    }
    downstream.publish(event);
  }

  public List<Activity> recent() {
    synchronized (recent) {
      return List.copyOf(recent);
    }
  }
}
