package io.github.erf88.stackemu.services.wiremock.domain;

/** A body: text, or base64 when the bytes are not valid UTF-8. */
public record Content(String text, boolean base64) {}
