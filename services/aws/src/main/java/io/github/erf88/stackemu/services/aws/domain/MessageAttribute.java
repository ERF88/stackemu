package io.github.erf88.stackemu.services.aws.domain;

/** A message attribute; {@code type} is String, Number or Binary, and Binary values are base64. */
public record MessageAttribute(String type, String value) {}
