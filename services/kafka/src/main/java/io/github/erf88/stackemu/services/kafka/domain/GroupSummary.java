package io.github.erf88.stackemu.services.kafka.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

public record GroupSummary(
    @Schema(required = true) String group,
    @Schema(required = true) String state,
    @Schema(required = true) int members,
    @Schema(required = true) long lag) {}
