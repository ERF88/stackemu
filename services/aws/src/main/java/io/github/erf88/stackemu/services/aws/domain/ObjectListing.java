package io.github.erf88.stackemu.services.aws.domain;

import java.util.List;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** One page of S3 objects under a prefix; {@code nextToken} is null on the last page. */
public record ObjectListing(
    @Schema(required = true) List<String> prefixes,
    @Schema(required = true) List<ObjectSummary> objects,
    String nextToken) {
  public ObjectListing {
    prefixes = prefixes == null ? List.of() : List.copyOf(prefixes);
    objects = objects == null ? List.of() : List.copyOf(objects);
  }
}
