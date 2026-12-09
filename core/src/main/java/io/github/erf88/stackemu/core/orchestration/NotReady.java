package io.github.erf88.stackemu.core.orchestration;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import java.util.Optional;

/** The 409 {@code service-not-ready} problem for a service that cannot answer yet. */
public final class NotReady {
  private NotReady() {}

  /** Why the service cannot answer: not declared, starting, failed (with the reason) or stopped. */
  public static StackEmuProblem problem(String displayName, Optional<ServiceState> state) {
    var detail =
        state
            .map(
                service ->
                    switch (service.status()) {
                      case STARTING -> displayName + " is starting";
                      case FAILED ->
                          displayName
                              + " failed: "
                              + service.failure().map(Failure::detail).orElse("see the overview");
                      case STOPPED -> displayName + " is stopped";
                      default -> displayName + " is not ready yet";
                    })
            .orElse(displayName + " is not declared in stackemu.yaml");
    return new StackEmuProblem("service-not-ready", 409, detail);
  }
}
