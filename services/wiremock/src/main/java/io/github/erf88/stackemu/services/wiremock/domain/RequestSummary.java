package io.github.erf88.stackemu.services.wiremock.domain;

import java.time.Instant;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** One request in the journal. {@code mockId} is set only when the request matched. */
public record RequestSummary(
    @Schema(required = true) String id,
    @Schema(required = true) Instant loggedAt,
    @Schema(required = true) String method,
    @Schema(required = true) String url,
    @Schema(required = true) int status,
    @Schema(required = true) boolean matched,
    String mockId) {}
