package io.github.erf88.stackemu.core.module;

import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.regex.Pattern;

/** The service modules available to this StackEmu, checked once. */
public final class ModuleRegistry {
  private static final Pattern ID = Pattern.compile("^[a-z][a-z0-9-]*$");
  private final List<ServiceModule> modules;

  public ModuleRegistry(List<ServiceModule> modules) {
    var ids = new HashSet<String>();
    for (var module : modules) {
      var descriptor = module.descriptor();
      if (!ID.matcher(descriptor.id()).matches())
        throw new IllegalArgumentException("invalid service id: " + descriptor.id());
      if (!ids.add(descriptor.id()))
        throw new IllegalArgumentException("service id declared twice: " + descriptor.id());
      if (descriptor.container().ports().isEmpty())
        throw new IllegalArgumentException("service declares no ports: " + descriptor.id());
    }
    this.modules = modules.stream().sorted(Comparator.comparing(m -> m.descriptor().id())).toList();
  }

  public Optional<ServiceModule> find(String id) {
    return modules.stream().filter(m -> m.descriptor().id().equals(id)).findFirst();
  }

  public List<ServiceModule> all() {
    return modules;
  }
}
