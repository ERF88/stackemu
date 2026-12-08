package io.github.erf88.stackemu.core.orchestration;

import static io.github.erf88.stackemu.core.orchestration.Configs.project;
import static io.github.erf88.stackemu.core.orchestration.Configs.service;
import static org.assertj.core.api.Assertions.assertThat;

import io.github.erf88.stackemu.core.module.ModuleRegistry;
import io.github.erf88.stackemu.core.testing.FakeModule;
import java.util.List;
import org.junit.jupiter.api.Test;

class ReconcilerTest {
  private final DesiredStateFactory factory =
      new DesiredStateFactory(
          new ModuleRegistry(
              List.of(new FakeModule("alpha", 80, 18080), new FakeModule("beta", 80, 18081))),
          "127.0.0.1",
          "1.0.0");
  private final DesiredState desired = factory.from(project("shop", true, service("alpha")));
  private final String hash = desired.services().getFirst().specHash();

  @Test
  void createsMissing() {
    assertThat(Reconciler.plan(desired, List.of()))
        .singleElement()
        .isInstanceOf(Action.Create.class);
  }

  @Test
  void adoptsRunningUnchanged() {
    assertThat(Reconciler.plan(desired, List.of(new ManagedContainer("c1", "alpha", hash, true))))
        .singleElement()
        .isInstanceOf(Action.Adopt.class);
  }

  @Test
  void replacesChanged() {
    assertThat(Reconciler.plan(desired, List.of(new ManagedContainer("c1", "alpha", "old", true))))
        .singleElement()
        .isInstanceOf(Action.Replace.class);
  }

  @Test
  void replacesStopped() {
    assertThat(Reconciler.plan(desired, List.of(new ManagedContainer("c1", "alpha", hash, false))))
        .singleElement()
        .isInstanceOf(Action.Replace.class);
  }

  @Test
  void removesUndeclared() {
    assertThat(
            Reconciler.plan(
                factory.from(project("shop", true)),
                List.of(new ManagedContainer("c2", "beta", "x", true))))
        .singleElement()
        .isEqualTo(new Action.Remove(new ManagedContainer("c2", "beta", "x", true)));
  }

  @Test
  void removesBeforeCreating() {
    var plan = Reconciler.plan(desired, List.of(new ManagedContainer("c2", "beta", "x", true)));

    assertThat(plan).hasSize(2);
    assertThat(plan.get(0)).isInstanceOf(Action.Remove.class);
    assertThat(plan.get(1)).isInstanceOf(Action.Create.class);
  }
}
