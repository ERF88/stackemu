package io.github.erf88.stackemu.services.kafka.domain;

public record TopicSummary(String name, int partitions, long messages) {}
