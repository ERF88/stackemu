package io.github.erf88.stackemu.services.wiremock.domain;

import java.util.List;

/** A journal entry with its headers and bodies. */
public record RequestDetails(
    RequestSummary summary,
    List<Header> requestHeaders,
    Content requestBody,
    List<Header> responseHeaders,
    Content responseBody) {}
