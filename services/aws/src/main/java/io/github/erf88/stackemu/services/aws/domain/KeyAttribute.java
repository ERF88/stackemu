package io.github.erf88.stackemu.services.aws.domain;

/** A DynamoDB key attribute; {@code type} is S, N or B. */
public record KeyAttribute(String name, String type) {}
