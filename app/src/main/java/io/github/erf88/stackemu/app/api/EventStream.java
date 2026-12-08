package io.github.erf88.stackemu.app.api;

import io.github.erf88.stackemu.core.event.PlatformEvent;
import io.smallrye.mutiny.Multi;
import io.smallrye.mutiny.operators.multi.processors.BroadcastProcessor;
import jakarta.enterprise.context.ApplicationScoped;

/** Fans platform events out to every open event stream. */
@ApplicationScoped
public class EventStream {
  private final BroadcastProcessor<PlatformEvent> processor = BroadcastProcessor.create();

  public void publish(PlatformEvent event) {
    processor.onNext(event);
  }

  public Multi<PlatformEvent> events() {
    return processor;
  }
}
