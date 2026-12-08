package io.github.erf88.stackemu.services.aws.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** Where an SQS queue moves messages received more than {@code maxReceiveCount} times. */
public record DeadLetterTarget(
    @Schema(required = true) String queueName, @Schema(required = true) int maxReceiveCount) {}
