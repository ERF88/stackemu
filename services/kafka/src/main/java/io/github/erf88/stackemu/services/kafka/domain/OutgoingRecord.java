package io.github.erf88.stackemu.services.kafka.domain;

import java.util.List;

/** A record to send; key and value are text, sent as UTF-8. */
public record OutgoingRecord(
    String key, String value, List<RecordHeader> headers, Integer partition) {
  public OutgoingRecord {
    headers = headers == null ? List.of() : List.copyOf(headers);
  }
}
