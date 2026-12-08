package io.github.erf88.stackemu.app;

import io.github.erf88.stackemu.app.api.PlatformView;
import io.github.erf88.stackemu.core.config.ConfigLoader;
import io.github.erf88.stackemu.core.config.ConfigResult;
import io.github.erf88.stackemu.core.event.Activity;
import io.github.erf88.stackemu.core.event.ActivityLog;
import io.github.erf88.stackemu.core.event.PlatformEvent;
import io.github.erf88.stackemu.core.module.ModuleRegistry;
import io.github.erf88.stackemu.core.orchestration.Orchestrator;
import io.github.erf88.stackemu.core.runtime.ContainerRuntime;
import io.github.erf88.stackemu.core.runtime.RuntimeUnavailableException;
import io.quarkus.runtime.ShutdownEvent;
import io.quarkus.runtime.StartupEvent;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import org.jboss.logging.Logger;

/** The running platform: reads stackemu.yaml, applies it, and describes the result. */
@ApplicationScoped
public class Platform {
  private static final Logger LOG = Logger.getLogger(Platform.class);
  private final StackEmuConfig config;
  private final ConfigLoader loader;
  private final Orchestrator orchestrator;
  private final ContainerRuntime runtime;
  private final ActivityLog activity;
  private final ModuleRegistry modules;
  private volatile ConfigResult result;
  private volatile Optional<String> runtimeProblem = Optional.empty();

  public Platform(
      StackEmuConfig config,
      ConfigLoader loader,
      Orchestrator orchestrator,
      ContainerRuntime runtime,
      ActivityLog activity,
      ModuleRegistry modules) {
    this.config = config;
    this.loader = loader;
    this.orchestrator = orchestrator;
    this.runtime = runtime;
    this.activity = activity;
    this.modules = modules;
  }

  void onStart(@Observes StartupEvent event) {
    reload();
  }

  void onStop(@Observes ShutdownEvent event) {
    orchestrator.shutdown();
  }

  /** Reads stackemu.yaml again and applies it; returns before services are ready. */
  public synchronized PlatformView reload() {
    result = loader.load(config.projectDir());
    try {
      runtime.verifyAvailable();
      runtimeProblem = Optional.empty();
    } catch (RuntimeUnavailableException e) {
      runtimeProblem = Optional.of(e.getMessage());
    }
    activity.publish(
        new PlatformEvent.ActivityRecorded(
            new Activity(
                Instant.now(),
                Activity.Level.INFO,
                "activity.configReloaded",
                Map.of("state", PlatformView.stateOf(result)))));
    if (result instanceof ConfigResult.Loaded(var project))
      orchestrator
          .apply(project)
          .whenComplete(
              (ignored, error) -> {
                if (error != null) LOG.error("Applying stackemu.yaml failed", error);
              });
    return view();
  }

  public PlatformView view() {
    var problem = orchestrator.runtimeProblem().or(() -> runtimeProblem);
    return PlatformView.of(result, problem, orchestrator.states(), activity.recent(), modules);
  }
}
