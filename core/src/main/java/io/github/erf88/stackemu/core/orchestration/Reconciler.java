package io.github.erf88.stackemu.core.orchestration;

import java.util.ArrayList;
import java.util.List;

/** Compares the desired state with the containers found and lists the actions, removals first. */
public final class Reconciler {
  private Reconciler() {}

  public static List<Action> plan(DesiredState desired, List<ManagedContainer> actual) {
    var actions = new ArrayList<Action>();
    var wanted = desired.services().stream().map(DesiredService::serviceId).toList();
    for (var container : actual)
      if (!wanted.contains(container.serviceId())) actions.add(new Action.Remove(container));
    for (var service : desired.services()) {
      var found =
          actual.stream().filter(c -> c.serviceId().equals(service.serviceId())).findFirst();
      if (found.isEmpty()) actions.add(new Action.Create(service));
      else if (found.get().running() && found.get().specHash().equals(service.specHash()))
        actions.add(new Action.Adopt(found.get(), service));
      else actions.add(new Action.Replace(found.get(), service));
    }
    return List.copyOf(actions);
  }
}
