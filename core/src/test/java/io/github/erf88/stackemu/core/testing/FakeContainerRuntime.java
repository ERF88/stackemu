package io.github.erf88.stackemu.core.testing;

import io.github.erf88.stackemu.core.orchestration.ContainerRequest;
import io.github.erf88.stackemu.core.orchestration.Labels;
import io.github.erf88.stackemu.core.orchestration.ManagedContainer;
import io.github.erf88.stackemu.core.runtime.ContainerRuntime;
import io.github.erf88.stackemu.core.runtime.ImageUnavailableException;
import io.github.erf88.stackemu.core.runtime.PortInUseException;
import io.github.erf88.stackemu.core.runtime.RuntimeUnavailableException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.IntConsumer;

/** An in-memory Docker host that records what was asked of it. */
public final class FakeContainerRuntime implements ContainerRuntime {
  public record Container(String id, ContainerRequest request, boolean running) {}

  private final Map<String, Container> containers = new LinkedHashMap<>();
  private final Set<String> images = new HashSet<>();
  private final Set<String> unavailableImages = new HashSet<>();
  private final Set<Integer> busyPorts = new HashSet<>();
  private final List<String> calls = new CopyOnWriteArrayList<>();
  private final Map<String, RuntimeException> createErrors = new LinkedHashMap<>();
  private volatile RuntimeException networkError;
  private volatile String unavailable;
  private volatile Optional<String> self = Optional.empty();
  private volatile Runnable onCreate = () -> {};
  private volatile Runnable onStop = () -> {};
  private int sequence;

  /** Runs before each create, outside the fake's lock; a test blocks here to hold an apply. */
  public FakeContainerRuntime onCreate(Runnable action) {
    onCreate = action;
    return this;
  }

  /** Runs before each stop, outside the fake's lock; a test sleeps or blocks here. */
  public FakeContainerRuntime onStop(Runnable action) {
    onStop = action;
    return this;
  }

  public FakeContainerRuntime unavailable(String detail) {
    unavailable = detail;
    return this;
  }

  public FakeContainerRuntime available() {
    unavailable = null;
    return this;
  }

  public FakeContainerRuntime insideContainer(String id) {
    self = Optional.of(id);
    return this;
  }

  public FakeContainerRuntime withImage(String image) {
    images.add(image);
    return this;
  }

  public FakeContainerRuntime withUnavailableImage(String image) {
    unavailableImages.add(image);
    return this;
  }

  public FakeContainerRuntime withBusyPort(int port) {
    busyPorts.add(port);
    return this;
  }

  /** Docker fails creating the container with this name, the way an unexpected API error does. */
  public synchronized FakeContainerRuntime failingCreate(String name, RuntimeException error) {
    createErrors.put(name, error);
    return this;
  }

  public FakeContainerRuntime failingNetwork(RuntimeException error) {
    networkError = error;
    return this;
  }

  public synchronized FakeContainerRuntime withContainer(
      String id, String project, String service, String hash, boolean running) {
    var labels = Map.of(Labels.PROJECT, project, Labels.SERVICE, service, Labels.SPEC_HASH, hash);
    var request =
        new ContainerRequest(
            "stackemu-" + project + "-" + service,
            "image",
            "net",
            service,
            Map.of(),
            List.of(),
            List.of(),
            Optional.empty(),
            labels);
    containers.put(id, new Container(id, request, running));
    return this;
  }

  public List<String> calls() {
    return calls;
  }

  public synchronized List<Container> containers() {
    return new ArrayList<>(containers.values());
  }

  @Override
  public void verifyAvailable() {
    if (unavailable != null) throw new RuntimeUnavailableException(unavailable);
  }

  @Override
  public Optional<String> selfContainerId() {
    return self;
  }

  @Override
  public synchronized List<ManagedContainer> listManaged(String project) {
    return containers.values().stream()
        .filter(c -> project.equals(c.request().labels().get(Labels.PROJECT)))
        .map(
            c ->
                new ManagedContainer(
                    c.id(),
                    c.request().labels().get(Labels.SERVICE),
                    c.request().labels().get(Labels.SPEC_HASH),
                    c.running()))
        .toList();
  }

  @Override
  public void ensureNetwork(String network, Map<String, String> labels) {
    calls.add("network " + network);
    if (networkError != null) throw networkError;
  }

  @Override
  public void attachSelf(String network) {
    calls.add("attach " + network);
  }

  @Override
  public boolean hasImage(String image) {
    return images.contains(image);
  }

  @Override
  public void pullImage(String image, IntConsumer percent) {
    calls.add("pull " + image);
    if (unavailableImages.contains(image)) throw new ImageUnavailableException(image, "no network");
    percent.accept(50);
    percent.accept(100);
    images.add(image);
  }

  @Override
  public String createAndStart(ContainerRequest request) {
    onCreate.run();
    return create(request);
  }

  private synchronized String create(ContainerRequest request) {
    calls.add("create " + request.name());
    var error = createErrors.get(request.name());
    if (error != null) throw error;
    for (var port : request.ports())
      if (busyPorts.contains(port.hostPort())) throw new PortInUseException(port.hostPort());
    var id = "c" + ++sequence;
    containers.put(id, new Container(id, request, true));
    return id;
  }

  @Override
  public void stop(String containerId, Duration timeout) {
    onStop.run();
    stopNow(containerId);
  }

  private synchronized void stopNow(String containerId) {
    calls.add("stop " + containerId);
    var c = containers.get(containerId);
    if (c != null) containers.put(containerId, new Container(c.id(), c.request(), false));
  }

  @Override
  public synchronized void remove(String containerId) {
    calls.add("remove " + containerId);
    containers.remove(containerId);
  }
}
