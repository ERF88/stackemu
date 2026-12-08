package io.github.erf88.stackemu.core.event;

import java.time.Instant;
import java.util.Map;

/** Something worth telling the developer; the console translates {@code messageKey}. */
public record Activity(Instant at, Level level, String messageKey, Map<String, String> args) {
  public Activity {
    args = Map.copyOf(args);
  }

  public enum Level {
    INFO,
    WARN,
    ERROR
  }
}
