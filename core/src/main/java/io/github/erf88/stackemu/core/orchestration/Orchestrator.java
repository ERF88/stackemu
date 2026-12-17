package io.github.erf88.stackemu.core.orchestration;

import io.github.erf88.stackemu.core.config.ProjectConfig;
import io.github.erf88.stackemu.core.event.Activity;
import io.github.erf88.stackemu.core.event.EventSink;
import io.github.erf88.stackemu.core.event.PlatformEvent;
import io.github.erf88.stackemu.core.module.ConnectionInfo;
import io.github.erf88.stackemu.core.module.Endpoint;
import io.github.erf88.stackemu.core.module.HealthCheck;
import io.github.erf88.stackemu.core.module.ServiceConnection;
import io.github.erf88.stackemu.core.runtime.ContainerRuntime;
import io.github.erf88.stackemu.core.runtime.HealthProbe;
import io.github.erf88.stackemu.core.runtime.ImageUnavailableException;
import io.github.erf88.stackemu.core.runtime.PortInUseException;
import io.github.erf88.stackemu.core.runtime.RuntimeUnavailableException;
import java.lang.System.Logger.Level;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * Brings the Docker host to what stackemu.yaml declares and reports every service's state. Calls to
 * {@link #apply} run one at a time; health checks of one apply run in parallel.
 */
public final class Orchestrator {
  private static final long PULL_EVENT_INTERVAL_MS = 500;
  private static final System.Logger LOG = System.getLogger(Orchestrator.class.getName());

  private final ContainerRuntime runtime;
  private final HealthProbe probe;
  private final DesiredStateFactory factory;
  private final EventSink events;
  private final Clock clock;
  private final OrchestratorSettings settings;
  private final ExecutorService worker =
      Executors.newSingleThreadExecutor(
          Thread.ofPlatform().name("stackemu-orchestrator").factory());
  private final Map<String, ServiceState> states = new LinkedHashMap<>();
  private final Map<String, String> containerIds = new ConcurrentHashMap<>();
  private volatile boolean closed;
  private volatile DesiredState current;
  private volatile Optional<String> runtimeProblem = Optional.empty();

  public Orchestrator(
      ContainerRuntime runtime,
      HealthProbe probe,
      DesiredStateFactory factory,
      EventSink events,
      Clock clock,
      OrchestratorSettings settings) {
    this.runtime = runtime;
    this.probe = probe;
    this.factory = factory;
    this.events = events;
    this.clock = clock;
    this.settings = settings;
  }

  /** Completes when every declared service is ready, degraded, or failed. */
  public CompletableFuture<Void> apply(ProjectConfig config) {
    if (closed) return CompletableFuture.completedFuture(null);
    try {
      return CompletableFuture.runAsync(() -> reconcile(config), worker);
    } catch (RejectedExecutionException e) {
      return CompletableFuture.completedFuture(null); // shutdown started after the check above
    }
  }

  public List<ServiceState> states() {
    synchronized (states) {
      return List.copyOf(states.values());
    }
  }

  /** How to reach a service; present only while it is ready or degraded. */
  public Optional<ServiceConnection> connection(String serviceId) {
    if (!isUp(statusOf(serviceId)) || !containerIds.containsKey(serviceId)) return Optional.empty();
    var desired = current;
    if (desired == null) return Optional.empty();
    return desired.services().stream()
        .filter(s -> s.serviceId().equals(serviceId))
        .findFirst()
        .map(this::connection);
  }

  public Optional<String> runtimeProblem() {
    return runtimeProblem;
  }

  /**
   * Refuses further applies, waits for the one in flight, then stops every service in parallel. All
   * of it shares one deadline, {@code shutdownTimeout}; a service still running after that is left
   * to Docker. Services are kept when {@code keepServices} is set.
   */
  public void shutdown() {
    var deadline = System.nanoTime() + settings.shutdownTimeout().toNanos();
    closed = true;
    worker.shutdown();
    var interrupted = false;
    try {
      if (!worker.awaitTermination(remaining(deadline), TimeUnit.NANOSECONDS)) {
        worker.shutdownNow();
        LOG.log(Level.WARNING, "an apply was still running at shutdown; it was cancelled");
      }
    } catch (InterruptedException e) {
      // Asked to hurry: skip the wait, but still stop what is running.
      worker.shutdownNow();
      interrupted = true;
    }
    try {
      if (!settings.keepServices()) stopAll(deadline);
    } finally {
      if (interrupted) Thread.currentThread().interrupt();
    }
  }

  private void stopAll(long deadline) {
    var stopTimeout = min(settings.stopTimeout(), Duration.ofNanos(remaining(deadline)));
    var stops = new ArrayList<CompletableFuture<Void>>();
    var stopper = Executors.newVirtualThreadPerTaskExecutor();
    for (var entry : Map.copyOf(containerIds).entrySet())
      stops.add(
          CompletableFuture.runAsync(
              () -> stop(entry.getKey(), entry.getValue(), stopTimeout), stopper));
    stopper.shutdown();
    try {
      CompletableFuture.allOf(stops.toArray(CompletableFuture[]::new))
          .get(remaining(deadline), TimeUnit.NANOSECONDS);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      LOG.log(Level.WARNING, "interrupted while stopping services; some may still be running");
    } catch (ExecutionException | TimeoutException e) {
      // What could not be stopped in time is left to Docker; the next start adopts or removes it.
      LOG.log(Level.WARNING, "some services did not stop in time and were left to Docker");
    }
  }

  private void stop(String serviceId, String containerId, Duration timeout) {
    try {
      runtime.stop(containerId, timeout);
    } catch (RuntimeException e) {
      LOG.log(Level.WARNING, "could not stop " + serviceId + "; it was left to Docker", e);
    }
    update(serviceId, ServiceStatus.STOPPED, null, imageOf(serviceId), List.of());
  }

  private static long remaining(long deadlineNanos) {
    return Math.max(0, deadlineNanos - System.nanoTime());
  }

  private static Duration min(Duration a, Duration b) {
    return a.compareTo(b) <= 0 ? a : b;
  }

  private void reconcile(ProjectConfig config) {
    if (closed) return;
    var declared = config.services().keySet();
    forgetAllBut(declared);
    try {
      runtime.verifyAvailable();
      runtimeProblem = Optional.empty();
    } catch (RuntimeUnavailableException e) {
      runtimeProblem = Optional.of(e.getMessage());
      for (var id : declared)
        fail(id, FailureCause.DOCKER_UNAVAILABLE, e.getMessage(), imageOf(id));
      return;
    }
    DesiredState desired;
    try {
      desired = factory.from(config);
    } catch (PortConflictException e) {
      var detail =
          e.getMessage() + "; give one of them another port: under services.<id> in stackemu.yaml";
      for (var id : declared)
        if (e.serviceIds().contains(id)) fail(id, FailureCause.PORT_CONFLICT, detail, imageOf(id));
      removeUndeclared(config.project(), declared);
      return;
    }
    current = desired;
    List<Action> actions;
    try {
      runtime.ensureNetwork(desired.network(), Map.of(Labels.PROJECT, desired.project()));
      runtime.attachSelf(desired.network());
      actions = Reconciler.plan(desired, runtime.listManaged(desired.project()));
    } catch (RuntimeException e) {
      for (var service : desired.services())
        fail(service.serviceId(), FailureCause.RUNTIME_ERROR, detail(e), service.request().image());
      return;
    }
    var checks = new ArrayList<CompletableFuture<Void>>();
    try (var health = Executors.newVirtualThreadPerTaskExecutor()) {
      for (var action : actions) {
        if (closed) break;
        try {
          switch (action) {
            case Action.Remove(var container) -> remove(container);
            case Action.Adopt(var container, var service) -> {
              containerIds.put(service.serviceId(), container.id());
              checks.add(CompletableFuture.runAsync(() -> becomeReady(service), health));
            }
            case Action.Replace(var old, var service) -> {
              remove(old);
              if (start(service))
                checks.add(CompletableFuture.runAsync(() -> becomeReady(service), health));
            }
            case Action.Create(var service) -> {
              if (start(service))
                checks.add(CompletableFuture.runAsync(() -> becomeReady(service), health));
            }
          }
        } catch (RuntimeException e) {
          // One service's unexpected Docker error must not stop the others.
          switch (action) {
            case Action.Remove(var container) ->
                activity(
                    Activity.Level.ERROR,
                    "activity.serviceFailed",
                    Map.of("service", container.serviceId(), "detail", detail(e)));
            case Action.Create(var s) -> failUnexpectedly(s, e);
            case Action.Replace(var old, var s) -> failUnexpectedly(s, e);
            case Action.Adopt(var container, var s) -> failUnexpectedly(s, e);
          }
        }
      }
      CompletableFuture.allOf(checks.toArray(CompletableFuture[]::new)).join();
    }
  }

  /** Without a desired state nothing can be planned, but services taken out still go away. */
  private void removeUndeclared(String project, Set<String> declared) {
    try {
      for (var container : runtime.listManaged(project))
        if (!declared.contains(container.serviceId())) remove(container);
    } catch (RuntimeException e) {
      activity(
          Activity.Level.ERROR,
          "activity.serviceFailed",
          Map.of("service", project, "detail", detail(e)));
    }
  }

  private void failUnexpectedly(DesiredService service, RuntimeException e) {
    fail(service.serviceId(), FailureCause.RUNTIME_ERROR, detail(e), service.request().image());
  }

  private static String detail(RuntimeException e) {
    var message = e.getMessage();
    return message == null || message.isBlank() ? e.getClass().getSimpleName() : message;
  }

  private void remove(ManagedContainer container) {
    // Take it out of connection() first, so no caller reaches a container that is going away.
    containerIds.remove(container.serviceId());
    runtime.stop(container.id(), settings.stopTimeout());
    runtime.remove(container.id());
    synchronized (states) {
      states.remove(container.serviceId());
    }
    activity(
        Activity.Level.INFO, "activity.serviceRemoved", Map.of("service", container.serviceId()));
  }

  /** Pulls the image and creates the container; false when the service failed. */
  private boolean start(DesiredService service) {
    var id = service.serviceId();
    var image = service.request().image();
    update(id, ServiceStatus.STARTING, null, image, List.of());
    try {
      if (!runtime.hasImage(image)) pull(id, image);
      containerIds.put(id, runtime.createAndStart(service.request()));
      return true;
    } catch (ImageUnavailableException e) {
      fail(id, FailureCause.IMAGE_UNAVAILABLE, e.getMessage(), image);
    } catch (PortInUseException e) {
      fail(
          id,
          FailureCause.PORT_IN_USE,
          "host port "
              + e.port()
              + " is already in use; choose another with port: under services."
              + id
              + " in stackemu.yaml",
          image);
    }
    return false;
  }

  private void pull(String id, String image) {
    var last = new long[] {Long.MIN_VALUE};
    runtime.pullImage(
        image,
        percent -> {
          var now = clock.millis();
          if (percent >= 100 || now - last[0] >= PULL_EVENT_INTERVAL_MS) {
            last[0] = now;
            events.publish(new PlatformEvent.ImagePullProgress(id, image, percent));
          }
        });
  }

  private void becomeReady(DesiredService service) {
    try {
      waitAndProvision(service);
    } catch (RuntimeException e) {
      failUnexpectedly(service, e);
    }
  }

  private void waitAndProvision(DesiredService service) {
    var id = service.serviceId();
    var image = service.request().image();
    var connection = connection(service);
    var check = service.module().descriptor().health();
    var endpoint = connection.internal().get(healthPort(check));
    if (endpoint == null) {
      fail(
          id,
          FailureCause.UNHEALTHY,
          service.module().descriptor().displayName()
              + " can be reached only when StackEmu runs in a container (port "
              + healthPort(check)
              + " is not published)",
          image);
      return;
    }
    var deadline = clock.instant().plus(check.startTimeout());
    if (!isUp(statusOf(id))) update(id, ServiceStatus.STARTING, null, image, List.of());
    while (!probe.isHealthy(check, endpoint)) {
      if (closed) return;
      if (clock.instant().isAfter(deadline)) {
        fail(
            id,
            FailureCause.UNHEALTHY,
            "not healthy after " + check.startTimeout().toSeconds() + "s",
            image);
        return;
      }
      sleep();
    }
    List<ConnectionInfo> connections = service.module().connections(connection);
    try {
      var report =
          service
              .module()
              .provisioner()
              .provision(connection, service.settings().body(), current.directory());
      if (!report.failed().isEmpty()) {
        degrade(id, String.join(", ", report.failed()), image, connections);
        return;
      }
    } catch (RuntimeException e) {
      degrade(id, String.valueOf(e.getMessage()), image, connections);
      return;
    }
    var wasReady = statusOf(id) == ServiceStatus.READY;
    update(id, ServiceStatus.READY, null, image, connections);
    if (!wasReady) activity(Activity.Level.INFO, "activity.serviceReady", Map.of("service", id));
  }

  private void degrade(String id, String detail, String image, List<ConnectionInfo> connections) {
    update(
        id,
        ServiceStatus.DEGRADED,
        new Failure(FailureCause.PROVISIONING_FAILED, detail),
        image,
        connections);
    activity(
        Activity.Level.WARN,
        "activity.provisioningFailed",
        Map.of("service", id, "detail", detail));
  }

  private static String healthPort(HealthCheck check) {
    return switch (check) {
      case HealthCheck.HttpCheck http -> http.portName();
      case HealthCheck.TcpCheck tcp -> tcp.portName();
    };
  }

  private ServiceConnection connection(DesiredService service) {
    var inside = runtime.selfContainerId().isPresent();
    var internal = new HashMap<String, Endpoint>();
    var external = new HashMap<String, Endpoint>();
    var networkPorts = new HashMap<String, Integer>();
    for (var spec : service.module().descriptor().container().ports()) {
      networkPorts.put(spec.name(), spec.networkPort());
      if (inside && !spec.published())
        internal.put(spec.name(), new Endpoint(service.request().alias(), spec.networkPort()));
    }
    for (var port : service.request().ports()) {
      internal.put(
          port.name(),
          inside
              ? new Endpoint(
                  service.request().alias(),
                  networkPorts.getOrDefault(port.name(), port.containerPort()))
              : new Endpoint("127.0.0.1", port.hostPort()));
      external.put(port.name(), new Endpoint("localhost", port.hostPort()));
    }
    return new ServiceConnection(service.serviceId(), internal, external, Map.of());
  }

  private void sleep() {
    try {
      Thread.sleep(settings.pollInterval());
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new IllegalStateException("interrupted while waiting for a service", e);
    }
  }

  private ServiceStatus statusOf(String id) {
    synchronized (states) {
      var state = states.get(id);
      return state == null ? null : state.status();
    }
  }

  private static boolean isUp(ServiceStatus status) {
    return status == ServiceStatus.READY || status == ServiceStatus.DEGRADED;
  }

  private String imageOf(String id) {
    synchronized (states) {
      var state = states.get(id);
      return state == null ? "" : state.image();
    }
  }

  private void forgetAllBut(Set<String> declared) {
    List<String> dropped;
    synchronized (states) {
      dropped = states.keySet().stream().filter(id -> !declared.contains(id)).toList();
      states.keySet().removeAll(dropped);
    }
    for (var id : dropped) events.publish(new PlatformEvent.ServiceRemoved(id));
  }

  private void fail(String id, FailureCause cause, String detail, String image) {
    update(id, ServiceStatus.FAILED, new Failure(cause, detail), image, List.of());
    activity(
        Activity.Level.ERROR, "activity.serviceFailed", Map.of("service", id, "detail", detail));
  }

  private void update(
      String id,
      ServiceStatus status,
      Failure failure,
      String image,
      List<ConnectionInfo> connections) {
    var state = new ServiceState(id, status, Optional.ofNullable(failure), image, connections);
    synchronized (states) {
      var previous = states.put(id, state);
      if (state.equals(previous)) return;
    }
    events.publish(new PlatformEvent.ServiceStateChanged(state));
  }

  private void activity(Activity.Level level, String key, Map<String, String> args) {
    events.publish(
        new PlatformEvent.ActivityRecorded(new Activity(clock.instant(), level, key, args)));
  }
}
