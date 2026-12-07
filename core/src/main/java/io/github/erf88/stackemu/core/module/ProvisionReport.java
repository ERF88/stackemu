package io.github.erf88.stackemu.core.module;

import java.util.List;

/** Resources created, already present, and failed, by name. */
public record ProvisionReport(List<String> created, List<String> existing, List<String> failed) {
  public ProvisionReport {
    created = List.copyOf(created);
    existing = List.copyOf(existing);
    failed = List.copyOf(failed);
  }
}
