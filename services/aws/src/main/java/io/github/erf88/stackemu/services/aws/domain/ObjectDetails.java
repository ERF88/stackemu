package io.github.erf88.stackemu.services.aws.domain;

import java.time.Instant;
import java.util.Map;

/** An S3 object's metadata, without its content. */
public record ObjectDetails(
    String key,
    long size,
    String contentType,
    Instant lastModified,
    String etag,
    Map<String, String> metadata) {
  public ObjectDetails {
    metadata = metadata == null ? Map.of() : Map.copyOf(metadata);
  }
}
