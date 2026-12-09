package io.github.erf88.stackemu.services.kafka.domain;

import java.util.List;

public record GroupDetails(
    String group, String state, List<GroupMember> members, List<PartitionOffset> offsets) {
  public GroupDetails {
    members = members == null ? List.of() : List.copyOf(members);
    offsets = offsets == null ? List.of() : List.copyOf(offsets);
  }
}
