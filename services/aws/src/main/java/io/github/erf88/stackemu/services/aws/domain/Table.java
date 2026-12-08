package io.github.erf88.stackemu.services.aws.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** A DynamoDB table; {@code sortKey} is null when the table has none. */
public record Table(
    @Schema(required = true) String name,
    @Schema(required = true) String status,
    @Schema(required = true) long itemCount,
    @Schema(required = true) KeyAttribute partitionKey,
    KeyAttribute sortKey) {}
