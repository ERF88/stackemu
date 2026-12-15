package io.github.erf88.stackemu.services.rabbitmq.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** A binding from an exchange to a queue (or to another exchange, named in {@code queue}). */
public record BindingInfo(
    @Schema(required = true) String exchange,
    @Schema(required = true) String queue,
    @Schema(required = true) String routingKey,
    @Schema(required = true) String propertiesKey) {}
