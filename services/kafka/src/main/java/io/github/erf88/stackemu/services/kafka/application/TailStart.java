package io.github.erf88.stackemu.services.kafka.application;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import java.time.Instant;

/** Where a message tail begins on every partition of its topic. */
public sealed interface TailStart {
  /** Only what is produced after the tail opens. */
  record Latest() implements TailStart {}

  /** Everything still retained. */
  record Earliest() implements TailStart {}

  /** This offset on every partition, clamped to each partition's range. */
  record Offset(long offset) implements TailStart {}

  /** The first record at or after this time on each partition. */
  record Timestamp(Instant at) implements TailStart {}

  /** The {@code start} query parameter with its {@code offset} or {@code timestamp}. */
  static TailStart parse(String start, Long offset, Long timestamp) {
    return switch (start == null || start.isBlank() ? "latest" : start) {
      case "latest" -> new Latest();
      case "earliest" -> new Earliest();
      case "offset" -> {
        if (offset == null || offset < 0) {
          throw invalid("start=offset needs an offset of 0 or more");
        }
        yield new Offset(offset);
      }
      case "timestamp" -> {
        if (timestamp == null || timestamp < 0) {
          throw invalid("start=timestamp needs a timestamp in epoch milliseconds");
        }
        yield new Timestamp(Instant.ofEpochMilli(timestamp));
      }
      default -> throw invalid("start is one of latest, earliest, offset or timestamp");
    };
  }

  private static StackEmuProblem invalid(String detail) {
    return new StackEmuProblem("invalid-request", 400, detail);
  }
}
