package io.github.erf88.stackemu.services.kafka.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

public record TopicConfigEntry(
    @Schema(required = true) String name,
    @Schema(required = true) String value,
    @Schema(required = true) boolean isDefault,
    @Schema(required = true) boolean editable) {}
