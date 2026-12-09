package io.github.erf88.stackemu.services.kafka.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

public record PartitionOffset(
    @Schema(required = true) String topic,
    @Schema(required = true) int partition,
    @Schema(required = true) long committed,
    @Schema(required = true) long end,
    @Schema(required = true) long lag) {}
