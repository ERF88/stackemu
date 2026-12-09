package io.github.erf88.stackemu.services.kafka.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "NewKafkaTopic")
public record NewTopic(
    @Schema(required = true) String name,
    @Schema(required = true) int partitions,
    Long retentionMs) {}
