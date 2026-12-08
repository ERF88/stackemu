package io.github.erf88.stackemu.app.testing;

import io.github.erf88.stackemu.core.module.ServiceModule;
import io.github.erf88.stackemu.core.runtime.ContainerRuntime;
import io.github.erf88.stackemu.core.runtime.HealthProbe;
import io.github.erf88.stackemu.core.testing.FakeContainerRuntime;
import io.github.erf88.stackemu.core.testing.FakeHealthProbe;
import io.github.erf88.stackemu.core.testing.FakeModule;
import jakarta.enterprise.inject.Produces;
import jakarta.inject.Singleton;

/** Replaces Docker with in-memory fakes and adds one fake service for every app test. */
public class TestBeans {
  public static final FakeContainerRuntime RUNTIME =
      new FakeContainerRuntime().withImage(FakeModule.IMAGE);

  @Produces
  @Singleton
  ContainerRuntime runtime() {
    return RUNTIME;
  }

  @Produces
  @Singleton
  HealthProbe probe() {
    return new FakeHealthProbe();
  }

  @Produces
  @Singleton
  ServiceModule fake() {
    return new FakeModule("fake", 80, 18080);
  }
}
