package io.github.erf88.stackemu.services.aws.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** A message attribute; {@code type} is String, Number or Binary, and Binary values are base64. */
public record MessageAttribute(
    @Schema(required = true) String type, @Schema(required = true) String value) {}
