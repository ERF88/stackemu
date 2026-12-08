package io.github.erf88.stackemu.services.aws.domain;

/** A DynamoDB table; {@code sortKey} is null when the table has none. */
public record Table(
    String name, String status, long itemCount, KeyAttribute partitionKey, KeyAttribute sortKey) {}
