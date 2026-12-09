package io.github.erf88.stackemu.services.kafka.domain;

import java.util.List;

public record TopicDetails(
    String name,
    List<PartitionInfo> partitions,
    List<TopicConfigEntry> config,
    List<TopicGroupLag> groups) {}
