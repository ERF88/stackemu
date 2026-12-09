package io.github.erf88.stackemu.services.kafka.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

public record OffsetReset(
    @Schema(required = true) String topic, @Schema(required = true) String to, Long timestamp) {}
