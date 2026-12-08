package io.github.erf88.stackemu.app.api;

import io.github.erf88.stackemu.core.event.PlatformEvent;
import io.smallrye.mutiny.Multi;
import io.smallrye.mutiny.operators.multi.processors.BroadcastProcessor;
import jakarta.enterprise.context.ApplicationScoped;

/** Fans platform events out to every open event stream. */
@ApplicationScoped
public class EventStream {
  private static final int BUFFER = 1024;
  private final BroadcastProcessor<PlatformEvent> processor = BroadcastProcessor.create();

  public void publish(PlatformEvent event) {
    processor.onNext(event);
  }

  /** Each subscriber gets its own buffer, so a burst never fails a slow event stream. */
  public Multi<PlatformEvent> events() {
    return processor.onOverflow().buffer(BUFFER);
  }
}
