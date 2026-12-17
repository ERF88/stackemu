package io.github.erf88.stackemu.services.wiremock.domain;

import java.util.List;

/** New journal entries, oldest first. */
public record JournalBatch(List<RequestSummary> requests) {}
