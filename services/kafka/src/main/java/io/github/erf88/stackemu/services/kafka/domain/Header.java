package io.github.erf88.stackemu.services.kafka.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** A record header; a null value is left out of the JSON. */
public record Header(@Schema(required = true) String key, Content value) {}
