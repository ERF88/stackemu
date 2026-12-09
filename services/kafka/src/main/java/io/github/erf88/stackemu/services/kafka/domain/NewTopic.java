package io.github.erf88.stackemu.services.kafka.domain;

public record NewTopic(String name, int partitions, Long retentionMs) {}
