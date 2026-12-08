package io.github.erf88.stackemu.app.api;

import io.github.erf88.stackemu.core.event.PlatformEvent;
import io.smallrye.mutiny.Multi;
import io.smallrye.mutiny.operators.multi.processors.BroadcastProcessor;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.concurrent.Flow.Processor;

/** Fans platform events out to every open event stream. */
@ApplicationScoped
public class EventStream {
  private static final int BUFFER = 1024;
  // Serialized: the orchestrator, its health checks and HTTP requests publish from many threads.
  private final Processor<PlatformEvent, PlatformEvent> processor =
      BroadcastProcessor.<PlatformEvent>create().serialized();

  public void publish(PlatformEvent event) {
    processor.onNext(event);
  }

  /** Each subscriber gets its own buffer, so a burst never fails a slow event stream. */
  public Multi<PlatformEvent> events() {
    return Multi.createFrom().publisher(processor).onOverflow().buffer(BUFFER);
  }
}
