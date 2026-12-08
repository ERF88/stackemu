package io.github.erf88.stackemu.core.config;

import java.util.OptionalInt;

/** A problem in stackemu.yaml; {@code path} is dotted, such as {@code services.kafka}. */
public record ConfigError(String path, String message, OptionalInt line) {}
