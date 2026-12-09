package io.github.erf88.stackemu.services.kafka.domain;

import java.util.List;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

public record TopicDetails(
    @Schema(required = true) String name,
    @Schema(required = true) List<PartitionInfo> partitions,
    @Schema(required = true) List<TopicConfigEntry> config,
    @Schema(required = true) List<TopicGroupLag> groups) {}
