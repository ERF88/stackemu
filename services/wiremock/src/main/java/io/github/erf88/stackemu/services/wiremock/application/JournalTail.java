package io.github.erf88.stackemu.services.wiremock.application;

import io.github.erf88.stackemu.services.wiremock.domain.RequestSummary;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.function.Supplier;

/**
 * Follows the journal. WireMock's {@code since} is exclusive at millisecond precision, so a poll
 * asks from one millisecond before the newest entry seen and drops the ids it already returned at
 * that millisecond: two requests logged in the same millisecond are never lost.
 */
public final class JournalTail {
  private static final DateTimeFormatter SINCE =
      DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'").withZone(ZoneOffset.UTC);

  private final Supplier<AdminClient> client;
  private final Set<String> seenAtCursor = new HashSet<>();
  private Long cursor; // newest loggedDate seen, in epoch ms; null before the first poll

  public JournalTail(Supplier<AdminClient> client) {
    this.client = client;
  }

  /** The entries not returned yet, oldest first. The first poll returns the whole journal. */
  public List<RequestSummary> poll() {
    var path =
        cursor == null
            ? "requests"
            : "requests?since=" + SINCE.format(Instant.ofEpochMilli(cursor - 1));
    var entries = client.get().get(path).path("requests"); // newest first
    var fresh = new ArrayList<RequestSummary>();
    for (var i = entries.size() - 1; i >= 0; i--) {
      var summary = Journal.summarize(entries.get(i));
      var at = summary.loggedAt().toEpochMilli();
      if (cursor != null && at == cursor && seenAtCursor.contains(summary.id())) continue;
      if (cursor != null && at < cursor) continue;
      fresh.add(summary);
    }
    for (var summary : fresh) {
      var at = summary.loggedAt().toEpochMilli();
      if (cursor == null || at > cursor) {
        cursor = at;
        seenAtCursor.clear();
      }
      if (at == cursor) seenAtCursor.add(summary.id());
    }
    return fresh;
  }
}
