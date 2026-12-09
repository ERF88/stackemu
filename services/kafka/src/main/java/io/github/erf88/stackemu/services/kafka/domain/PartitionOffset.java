package io.github.erf88.stackemu.services.kafka.domain;

public record PartitionOffset(String topic, int partition, long committed, long end, long lag) {}
