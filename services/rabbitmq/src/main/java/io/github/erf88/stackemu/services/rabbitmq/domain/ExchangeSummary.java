package io.github.erf88.stackemu.services.rabbitmq.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** An exchange in the list; the default exchange is named {@code amq.default}. */
public record ExchangeSummary(
    @Schema(required = true) String name,
    @Schema(required = true) String type,
    @Schema(required = true) boolean durable) {}
