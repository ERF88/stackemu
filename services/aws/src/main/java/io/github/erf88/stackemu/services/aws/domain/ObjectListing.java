package io.github.erf88.stackemu.services.aws.domain;

import java.util.List;

/** One page of S3 objects under a prefix; {@code nextToken} is null on the last page. */
public record ObjectListing(List<String> prefixes, List<ObjectSummary> objects, String nextToken) {
  public ObjectListing {
    prefixes = prefixes == null ? List.of() : List.copyOf(prefixes);
    objects = objects == null ? List.of() : List.copyOf(objects);
  }
}
