package io.github.erf88.stackemu.services.kafka.domain;

import java.util.List;

/** {@code assignments} are {@code topic-partition} names. */
public record GroupMember(String memberId, String clientId, String host, List<String> assignments) {
  public GroupMember {
    assignments = assignments == null ? List.of() : List.copyOf(assignments);
  }
}
