package io.github.erf88.stackemu.services.wiremock.domain;

import java.time.Instant;

/** One request in the journal. {@code mockId} is set only when the request matched. */
public record RequestSummary(
    String id,
    Instant loggedAt,
    String method,
    String url,
    int status,
    boolean matched,
    String mockId) {}
