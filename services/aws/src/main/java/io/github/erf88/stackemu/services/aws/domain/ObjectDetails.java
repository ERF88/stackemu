package io.github.erf88.stackemu.services.aws.domain;

import java.time.Instant;
import java.util.Map;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** An S3 object's metadata, without its content. */
public record ObjectDetails(
    @Schema(required = true) String key,
    @Schema(required = true) long size,
    String contentType,
    @Schema(required = true) Instant lastModified,
    @Schema(required = true) String etag,
    @Schema(required = true) Map<String, String> metadata) {
  public ObjectDetails {
    metadata = metadata == null ? Map.of() : Map.copyOf(metadata);
  }
}
