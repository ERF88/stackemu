package io.github.erf88.stackemu.services.aws.domain;

import java.time.Instant;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** An S3 bucket. */
public record Bucket(
    @Schema(required = true) String name, @Schema(required = true) Instant createdAt) {}
