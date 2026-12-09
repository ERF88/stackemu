package io.github.erf88.stackemu.services.kafka.domain;

public record PartitionInfo(int partition, long startOffset, long endOffset, int leader) {}
