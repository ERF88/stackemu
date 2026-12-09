package io.github.erf88.stackemu.services.kafka.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

public record Content(
    @Schema(required = true) String text, @Schema(required = true) boolean base64) {}
