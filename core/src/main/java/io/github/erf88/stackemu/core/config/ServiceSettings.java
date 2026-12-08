package io.github.erf88.stackemu.core.config;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.Optional;
import java.util.OptionalInt;

/** One service's settings: the image and port overrides, and the module-specific body. */
public record ServiceSettings(
    String serviceId, Optional<String> image, OptionalInt port, JsonNode body) {}
