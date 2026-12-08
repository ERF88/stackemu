package io.github.erf88.stackemu.app;

import io.github.erf88.stackemu.app.api.EventStream;
import io.github.erf88.stackemu.core.config.ConfigLoader;
import io.github.erf88.stackemu.core.config.SchemaAssembler;
import io.github.erf88.stackemu.core.event.ActivityLog;
import io.github.erf88.stackemu.core.module.ModuleRegistry;
import io.github.erf88.stackemu.core.module.ServiceModule;
import io.github.erf88.stackemu.core.orchestration.DesiredStateFactory;
import io.github.erf88.stackemu.core.orchestration.Orchestrator;
import io.github.erf88.stackemu.core.orchestration.OrchestratorSettings;
import io.github.erf88.stackemu.core.runtime.ContainerRuntime;
import io.github.erf88.stackemu.core.runtime.HealthProbe;
import io.github.erf88.stackemu.runtime.docker.DockerContainerRuntime;
import io.github.erf88.stackemu.runtime.docker.NetworkHealthProbe;
import io.quarkus.arc.All;
import io.quarkus.arc.DefaultBean;
import jakarta.enterprise.inject.Produces;
import jakarta.inject.Singleton;
import java.net.http.HttpClient;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import org.eclipse.microprofile.config.inject.ConfigProperty;

/** Wires the core with Docker and the service modules found on the classpath. */
public class PlatformProducer {
  @Produces
  @Singleton
  @DefaultBean
  ContainerRuntime runtime() {
    return DockerContainerRuntime.fromEnvironment();
  }

  @Produces
  @Singleton
  @DefaultBean
  HealthProbe probe() {
    return new NetworkHealthProbe(HttpClient.newHttpClient());
  }

  @Produces
  @Singleton
  ModuleRegistry modules(@All List<ServiceModule> modules) {
    return new ModuleRegistry(modules);
  }

  @Produces
  @Singleton
  ConfigLoader loader(ModuleRegistry modules) {
    return new ConfigLoader(SchemaAssembler.assemble(modules));
  }

  @Produces
  @Singleton
  ActivityLog activity(EventStream stream) {
    return new ActivityLog(stream::publish, 200);
  }

  @Produces
  @Singleton
  Orchestrator orchestrator(
      ContainerRuntime runtime,
      HealthProbe probe,
      ModuleRegistry modules,
      ActivityLog activity,
      StackEmuConfig config,
      @ConfigProperty(name = "quarkus.application.version", defaultValue = "dev") String version) {
    return new Orchestrator(
        runtime,
        probe,
        new DesiredStateFactory(modules, config.bindAddress(), version),
        activity,
        Clock.systemUTC(),
        new OrchestratorSettings(
            config.keepServices(),
            Duration.ofSeconds(10),
            Duration.ofMillis(500),
            config.shutdownTimeout()));
  }
}
