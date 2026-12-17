package io.github.erf88.stackemu.services.wiremock.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** One header value; a header with several values becomes several of these. */
@Schema(name = "WireMockHeader")
public record Header(@Schema(required = true) String name, @Schema(required = true) String value) {}
