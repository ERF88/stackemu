package io.github.erf88.stackemu.services.aws.domain;

import java.time.Instant;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** One S3 object in a listing. */
public record ObjectSummary(
    @Schema(required = true) String key,
    @Schema(required = true) long size,
    @Schema(required = true) Instant lastModified,
    @Schema(required = true) String etag) {}
