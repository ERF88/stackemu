package io.github.erf88.stackemu.runtime.docker;

import com.github.dockerjava.api.DockerClient;
import com.github.dockerjava.api.async.ResultCallback;
import com.github.dockerjava.api.exception.DockerException;
import com.github.dockerjava.api.exception.NotFoundException;
import com.github.dockerjava.api.exception.NotModifiedException;
import com.github.dockerjava.api.model.Bind;
import com.github.dockerjava.api.model.ExposedPort;
import com.github.dockerjava.api.model.HostConfig;
import com.github.dockerjava.api.model.Ports;
import com.github.dockerjava.api.model.PullResponseItem;
import com.github.dockerjava.api.model.Volume;
import com.github.dockerjava.core.DefaultDockerClientConfig;
import com.github.dockerjava.core.DockerClientConfig;
import com.github.dockerjava.core.DockerClientImpl;
import com.github.dockerjava.httpclient5.ApacheDockerHttpClient;
import io.github.erf88.stackemu.core.orchestration.ContainerRequest;
import io.github.erf88.stackemu.core.orchestration.Labels;
import io.github.erf88.stackemu.core.orchestration.ManagedContainer;
import io.github.erf88.stackemu.core.runtime.ContainerRuntime;
import io.github.erf88.stackemu.core.runtime.ImageUnavailableException;
import io.github.erf88.stackemu.core.runtime.PortInUseException;
import io.github.erf88.stackemu.core.runtime.RuntimeUnavailableException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.IntConsumer;

/** Drives the Docker Engine API through docker-java. */
public final class DockerContainerRuntime implements ContainerRuntime {
  private static final String SOCKET_FIX =
      "start StackEmu with -v /var/run/docker.sock:/var/run/docker.sock";

  private final DockerClient client;
  private volatile Optional<String> self;

  public DockerContainerRuntime(DockerClient client) {
    this.client = client;
  }

  /** A client for {@code DOCKER_HOST}, or the default socket when it is not set. */
  public static DockerContainerRuntime fromEnvironment() {
    return create(DefaultDockerClientConfig.createDefaultConfigBuilder().build());
  }

  public static DockerContainerRuntime forHost(String dockerHost) {
    return create(
        DefaultDockerClientConfig.createDefaultConfigBuilder().withDockerHost(dockerHost).build());
  }

  private static DockerContainerRuntime create(DockerClientConfig config) {
    var http =
        new ApacheDockerHttpClient.Builder()
            .dockerHost(config.getDockerHost())
            .sslConfig(config.getSSLConfig())
            .connectionTimeout(Duration.ofSeconds(3))
            .responseTimeout(Duration.ofMinutes(10))
            .build();
    return new DockerContainerRuntime(DockerClientImpl.getInstance(config, http));
  }

  @Override
  public void verifyAvailable() {
    try {
      client.pingCmd().exec();
    } catch (RuntimeException e) {
      throw new RuntimeUnavailableException(
          "Docker is unavailable (" + e.getMessage() + "); " + SOCKET_FIX);
    }
  }

  @Override
  public Optional<String> selfContainerId() {
    var found = self;
    if (found == null) {
      found = Optional.empty();
      var hostname = System.getenv("HOSTNAME");
      if (hostname != null && Files.exists(Path.of("/.dockerenv"))) {
        try {
          found = Optional.of(client.inspectContainerCmd(hostname).exec().getId());
        } catch (NotFoundException e) {
          found = Optional.empty();
        }
      }
      self = found;
    }
    return found;
  }

  @Override
  public List<ManagedContainer> listManaged(String project) {
    return client
        .listContainersCmd()
        .withShowAll(true)
        .withLabelFilter(Map.of(Labels.PROJECT, project))
        .exec()
        .stream()
        .map(
            c ->
                new ManagedContainer(
                    c.getId(),
                    c.getLabels().get(Labels.SERVICE),
                    c.getLabels().getOrDefault(Labels.SPEC_HASH, ""),
                    "running".equals(c.getState())))
        .toList();
  }

  @Override
  public void ensureNetwork(String network, Map<String, String> labels) {
    var exists =
        client.listNetworksCmd().withNameFilter(network).exec().stream()
            .anyMatch(n -> n.getName().equals(network));
    if (!exists)
      client.createNetworkCmd().withName(network).withDriver("bridge").withLabels(labels).exec();
  }

  /** Removes a network StackEmu created; a missing network is not an error. */
  public void removeNetwork(String network) {
    try {
      client.removeNetworkCmd(network).exec();
    } catch (NotFoundException e) {
      // already gone
    }
  }

  @Override
  public void attachSelf(String network) {
    var id = selfContainerId();
    if (id.isEmpty()) return;
    var networks = client.inspectContainerCmd(id.get()).exec().getNetworkSettings().getNetworks();
    if (networks != null && networks.containsKey(network)) return;
    client.connectToNetworkCmd().withNetworkId(network).withContainerId(id.get()).exec();
  }

  @Override
  public boolean hasImage(String image) {
    try {
      client.inspectImageCmd(image).exec();
      return true;
    } catch (NotFoundException e) {
      return false;
    }
  }

  @Override
  public void pullImage(String image, IntConsumer percent) {
    var layers = new HashMap<String, long[]>();
    try {
      client
          .pullImageCmd(image)
          .exec(
              new ResultCallback.Adapter<PullResponseItem>() {
                @Override
                public void onNext(PullResponseItem item) {
                  var detail = item.getProgressDetail();
                  if (item.getId() == null || detail == null || detail.getTotal() == null) return;
                  layers.put(item.getId(), new long[] {detail.getCurrent(), detail.getTotal()});
                  long current = 0;
                  long total = 0;
                  for (var layer : layers.values()) {
                    current += layer[0];
                    total += layer[1];
                  }
                  if (total > 0) percent.accept((int) Math.min(99, current * 100 / total));
                }
              })
          .awaitCompletion();
    } catch (DockerException e) {
      throw new ImageUnavailableException(image, e.getMessage());
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new ImageUnavailableException(image, "interrupted");
    }
    if (!hasImage(image)) throw new ImageUnavailableException(image, "pull did not complete");
    percent.accept(100);
  }

  @Override
  public String createAndStart(ContainerRequest request) {
    var bindings = new Ports();
    var exposed =
        request.ports().stream()
            .map(
                port -> {
                  var exposedPort = ExposedPort.tcp(port.containerPort());
                  bindings.bind(
                      exposedPort, Ports.Binding.bindIpAndPort(port.hostIp(), port.hostPort()));
                  return exposedPort;
                })
            .toList();
    var host =
        HostConfig.newHostConfig().withPortBindings(bindings).withNetworkMode(request.network());
    request
        .volume()
        .ifPresent(v -> host.withBinds(new Bind(v.volume(), new Volume(v.containerPath()))));
    var create =
        client
            .createContainerCmd(request.image())
            .withName(request.name())
            .withLabels(request.labels())
            .withEnv(
                request.env().entrySet().stream()
                    .map(e -> e.getKey() + "=" + e.getValue())
                    .toList())
            .withExposedPorts(exposed)
            .withHostConfig(host)
            .withAliases(request.alias());
    if (!request.command().isEmpty()) create.withCmd(request.command());
    var id = create.exec().getId();
    try {
      client.startContainerCmd(id).exec();
      return id;
    } catch (DockerException e) {
      remove(id);
      var message = String.valueOf(e.getMessage());
      if (message.contains("port is already allocated")
          || message.contains("address already in use"))
        throw new PortInUseException(busyPort(request, message));
      throw e;
    }
  }

  private static int busyPort(ContainerRequest request, String message) {
    return request.ports().stream()
        .filter(p -> message.contains(":" + p.hostPort()))
        .findFirst()
        .orElse(request.ports().getFirst())
        .hostPort();
  }

  @Override
  public void stop(String containerId, Duration timeout) {
    try {
      client.stopContainerCmd(containerId).withTimeout((int) timeout.toSeconds()).exec();
    } catch (NotFoundException | NotModifiedException e) {
      // already stopped or gone
    }
  }

  @Override
  public void remove(String containerId) {
    try {
      client.removeContainerCmd(containerId).withForce(true).exec();
    } catch (NotFoundException e) {
      // already gone
    }
  }
}
