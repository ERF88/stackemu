package io.github.erf88.stackemu.services.wiremock.domain;

/** One header value; a header with several values becomes several of these. */
public record Header(String name, String value) {}
