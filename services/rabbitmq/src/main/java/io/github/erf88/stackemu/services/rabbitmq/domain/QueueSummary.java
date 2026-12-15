package io.github.erf88.stackemu.services.rabbitmq.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** A queue in the list; {@code type} is classic, quorum or stream. */
public record QueueSummary(
    @Schema(required = true) String name,
    @Schema(required = true) String type,
    @Schema(required = true) boolean durable,
    @Schema(required = true) long ready,
    @Schema(required = true) long unacknowledged,
    @Schema(required = true) int consumers,
    @Schema(required = true) double publishRate,
    @Schema(required = true) double deliverRate) {}
