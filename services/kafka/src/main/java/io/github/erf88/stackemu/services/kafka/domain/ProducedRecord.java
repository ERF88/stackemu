package io.github.erf88.stackemu.services.kafka.domain;

import java.time.Instant;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

public record ProducedRecord(
    @Schema(required = true) int partition,
    @Schema(required = true) long offset,
    @Schema(required = true) Instant timestamp) {}
