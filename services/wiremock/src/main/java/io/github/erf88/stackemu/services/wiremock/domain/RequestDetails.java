package io.github.erf88.stackemu.services.wiremock.domain;

import java.util.List;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** A journal entry with its headers and bodies. */
public record RequestDetails(
    @Schema(required = true) RequestSummary summary,
    @Schema(required = true) List<Header> requestHeaders,
    Content requestBody,
    @Schema(required = true) List<Header> responseHeaders,
    Content responseBody) {}
