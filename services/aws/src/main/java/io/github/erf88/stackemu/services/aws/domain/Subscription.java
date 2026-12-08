package io.github.erf88.stackemu.services.aws.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** An SNS subscription. */
public record Subscription(
    @Schema(required = true) String arn,
    @Schema(required = true) String protocol,
    @Schema(required = true) String endpoint) {}
