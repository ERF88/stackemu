package io.github.erf88.stackemu.services.aws.domain;

import java.time.Instant;

/** One S3 object in a listing. */
public record ObjectSummary(String key, long size, Instant lastModified, String etag) {}
