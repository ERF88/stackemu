package io.github.erf88.stackemu.services.aws.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** An SNS topic and how many subscriptions it has. */
public record Topic(
    @Schema(required = true) String name,
    @Schema(required = true) String arn,
    @Schema(required = true) boolean fifo,
    @Schema(required = true) int subscriptions) {}
