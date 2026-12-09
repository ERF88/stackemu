package io.github.erf88.stackemu.services.kafka.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

public record PartitionInfo(
    @Schema(required = true) int partition,
    @Schema(required = true) long startOffset,
    @Schema(required = true) long endOffset,
    @Schema(required = true) int leader) {}
