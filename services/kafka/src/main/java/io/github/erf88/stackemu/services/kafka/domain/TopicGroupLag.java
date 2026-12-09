package io.github.erf88.stackemu.services.kafka.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

public record TopicGroupLag(
    @Schema(required = true) String group, @Schema(required = true) long lag) {}
