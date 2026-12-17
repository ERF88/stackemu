package io.github.erf88.stackemu.services.wiremock.domain;

/** One row of the mock list; {@code name} is null when unnamed. */
public record MockSummary(
    String id,
    String name,
    String method,
    String url,
    String urlKind,
    int status,
    boolean fromFolder) {}
