package io.github.erf88.stackemu.app.api;

import io.github.erf88.stackemu.core.config.ConfigError;
import io.github.erf88.stackemu.core.config.ConfigResult;
import io.github.erf88.stackemu.core.event.Activity;
import io.github.erf88.stackemu.core.module.ConnectionInfo;
import io.github.erf88.stackemu.core.module.ModuleRegistry;
import io.github.erf88.stackemu.core.orchestration.ServiceState;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** Everything the overview shows. */
public record PlatformView(
    @Schema(required = true) RuntimeView runtime,
    @Schema(required = true) ConfigView config,
    @Schema(required = true) List<ServiceView> services,
    @Schema(required = true) List<Activity> activity) {
  private static final int ACTIVITY_LIMIT = 50;

  public record RuntimeView(@Schema(required = true) boolean available, String detail) {}

  public record ConfigView(
      @Schema(
              required = true,
              enumeration = {"loaded", "missing", "invalid"})
          String state,
      String project,
      Boolean persistence,
      @Schema(required = true) List<ConfigErrorView> errors) {}

  public record ConfigErrorView(
      @Schema(required = true) String path,
      @Schema(required = true) String message,
      Integer line) {}

  public record ServiceView(
      @Schema(required = true) String id,
      @Schema(required = true) String displayName,
      String color,
      @Schema(
              required = true,
              enumeration = {"starting", "ready", "degraded", "failed", "stopped"})
          String status,
      FailureView failure,
      @Schema(required = true) String image,
      @Schema(required = true) List<ConnectionInfo> connections) {}

  public record FailureView(
      @Schema(
              required = true,
              enumeration = {
                "DOCKER_UNAVAILABLE",
                "IMAGE_UNAVAILABLE",
                "PORT_IN_USE",
                "PORT_CONFLICT",
                "UNHEALTHY",
                "PROVISIONING_FAILED",
                "RUNTIME_ERROR"
              })
          String cause,
      @Schema(required = true) String detail) {}

  public static String stateOf(ConfigResult result) {
    return switch (result) {
      case ConfigResult.Loaded loaded -> "loaded";
      case ConfigResult.Missing missing -> "missing";
      case ConfigResult.Invalid invalid -> "invalid";
    };
  }

  public static PlatformView of(
      ConfigResult result,
      Optional<String> runtimeProblem,
      List<ServiceState> states,
      List<Activity> activity,
      ModuleRegistry modules) {
    return new PlatformView(
        new RuntimeView(runtimeProblem.isEmpty(), runtimeProblem.orElse(null)),
        config(result),
        states.stream().map(state -> service(state, modules)).toList(),
        activity.stream().limit(ACTIVITY_LIMIT).toList());
  }

  public static ServiceView service(ServiceState state, ModuleRegistry modules) {
    var descriptor = modules.find(state.serviceId()).map(m -> m.descriptor());
    return new ServiceView(
        state.serviceId(),
        descriptor.map(d -> d.displayName()).orElse(state.serviceId()),
        descriptor.map(d -> d.color()).orElse(null),
        state.status().name().toLowerCase(Locale.ROOT),
        state.failure().map(f -> new FailureView(f.cause().name(), f.detail())).orElse(null),
        state.image(),
        state.connections());
  }

  private static ConfigView config(ConfigResult result) {
    return switch (result) {
      case ConfigResult.Loaded(var project) ->
          new ConfigView("loaded", project.project(), project.persistence(), List.of());
      case ConfigResult.Missing missing -> new ConfigView("missing", null, null, List.of());
      case ConfigResult.Invalid(var errors) ->
          new ConfigView("invalid", null, null, errors.stream().map(PlatformView::error).toList());
    };
  }

  private static ConfigErrorView error(ConfigError error) {
    return new ConfigErrorView(
        error.path(), error.message(), error.line().isPresent() ? error.line().getAsInt() : null);
  }
}
