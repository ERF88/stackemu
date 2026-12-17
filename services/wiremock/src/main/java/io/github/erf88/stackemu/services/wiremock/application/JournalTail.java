package io.github.erf88.stackemu.services.wiremock.application;

import io.github.erf88.stackemu.services.wiremock.domain.RequestSummary;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.function.Supplier;

/**
 * Follows the journal. WireMock stamps {@code loggedDate} when a request arrives but appends it to
 * the journal once the response is rendered, so a slow request can show up after a newer one. Each
 * poll therefore asks from a lookback window before the newest entry seen and skips the ids it
 * already returned (a bounded set), so neither late entries nor same-millisecond ones are lost.
 */
public final class JournalTail {
  private static final DateTimeFormatter SINCE =
      DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'").withZone(ZoneOffset.UTC);
  private static final long LOOKBACK_MS = 10_000;
  private static final int MAX_SEEN = 1000;

  private final Supplier<AdminClient> client;
  private final Set<String> seen = new LinkedHashSet<>(); // insertion order: oldest evicted first
  private Long cursor; // newest loggedDate seen, in epoch ms; null before the first poll

  public JournalTail(Supplier<AdminClient> client) {
    this.client = client;
  }

  /** The entries not returned yet, oldest first. The first poll returns the whole journal. */
  public List<RequestSummary> poll() {
    var path =
        cursor == null
            ? "requests"
            : "requests?since=" + SINCE.format(Instant.ofEpochMilli(cursor - LOOKBACK_MS));
    var entries = client.get().get(path).path("requests"); // newest first
    var fresh = new ArrayList<RequestSummary>();
    for (var i = entries.size() - 1; i >= 0; i--) {
      var summary = Journal.summarize(entries.get(i));
      if (seen.add(summary.id())) {
        fresh.add(summary);
        var at = summary.loggedAt().toEpochMilli();
        if (cursor == null || at > cursor) cursor = at;
      }
    }
    var excess = seen.size() - MAX_SEEN;
    for (var it = seen.iterator(); excess-- > 0 && it.hasNext(); ) {
      it.next();
      it.remove();
    }
    return fresh;
  }
}
