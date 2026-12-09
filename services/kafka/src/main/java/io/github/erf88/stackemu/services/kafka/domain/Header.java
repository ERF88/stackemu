package io.github.erf88.stackemu.services.kafka.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

public record Header(@Schema(required = true) String key, @Schema(required = true) Content value) {}
