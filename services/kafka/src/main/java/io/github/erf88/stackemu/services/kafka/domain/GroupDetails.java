package io.github.erf88.stackemu.services.kafka.domain;

import java.util.List;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

public record GroupDetails(
    @Schema(required = true) String group,
    @Schema(required = true) String state,
    @Schema(required = true) List<GroupMember> members,
    @Schema(required = true) List<PartitionOffset> offsets) {
  public GroupDetails {
    members = members == null ? List.of() : List.copyOf(members);
    offsets = offsets == null ? List.of() : List.copyOf(offsets);
  }
}
