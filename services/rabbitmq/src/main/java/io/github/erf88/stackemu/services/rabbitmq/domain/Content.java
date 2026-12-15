package io.github.erf88.stackemu.services.rabbitmq.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "RabbitContent")
public record Content(
    @Schema(required = true) String text, @Schema(required = true) boolean base64) {}
