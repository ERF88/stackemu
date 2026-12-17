package io.github.erf88.stackemu.services.wiremock.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** One row of the mock list; {@code name} is null when unnamed. */
public record MockSummary(
    @Schema(required = true) String id,
    String name,
    @Schema(required = true) String method,
    @Schema(required = true) String url,
    @Schema(required = true) String urlKind,
    @Schema(required = true) int status,
    @Schema(required = true) boolean fromFolder) {}
