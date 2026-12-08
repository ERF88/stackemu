package io.github.erf88.stackemu.services.aws.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** A DynamoDB key attribute; {@code type} is S, N or B. */
public record KeyAttribute(
    @Schema(required = true) String name, @Schema(required = true) String type) {}
