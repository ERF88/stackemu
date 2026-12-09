package io.github.erf88.stackemu.services.kafka.domain;

public record OffsetReset(String topic, String to, Long timestamp) {}
