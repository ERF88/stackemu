package io.github.erf88.stackemu.services.aws.domain;

import java.time.Instant;

/** An S3 bucket. */
public record Bucket(String name, Instant createdAt) {}
