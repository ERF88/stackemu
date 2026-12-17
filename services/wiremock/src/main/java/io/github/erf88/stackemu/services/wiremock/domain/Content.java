package io.github.erf88.stackemu.services.wiremock.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** A body: text, or base64 when the bytes are not valid UTF-8. */
@Schema(name = "WireMockContent")
public record Content(
    @Schema(required = true) String text, @Schema(required = true) boolean base64) {}
