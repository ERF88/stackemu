package io.github.erf88.stackemu.services.kafka.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

public record RecordHeader(
    @Schema(required = true) String key, @Schema(required = true) String value) {}
