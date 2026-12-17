package io.github.erf88.stackemu.services.wiremock.domain;

import java.util.List;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** New journal entries, oldest first. */
public record JournalBatch(@Schema(required = true) List<RequestSummary> requests) {}
