package io.github.erf88.stackemu.services.kafka.domain;

import java.util.List;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** {@code assignments} are {@code topic-partition} names. */
public record GroupMember(
    @Schema(required = true) String memberId,
    @Schema(required = true) String clientId,
    @Schema(required = true) String host,
    @Schema(required = true) List<String> assignments) {
  public GroupMember {
    assignments = assignments == null ? List.of() : List.copyOf(assignments);
  }
}
