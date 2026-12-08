package io.github.erf88.stackemu.core.runtime;

import io.github.erf88.stackemu.core.orchestration.ContainerRequest;
import io.github.erf88.stackemu.core.orchestration.ManagedContainer;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.IntConsumer;

/** The container engine StackEmu drives. */
public interface ContainerRuntime {
  /** Throws {@link RuntimeUnavailableException} when the engine cannot be reached. */
  void verifyAvailable();

  /** This process's own container, or empty when it does not run in one. */
  Optional<String> selfContainerId();

  List<ManagedContainer> listManaged(String project);

  void ensureNetwork(String network, Map<String, String> labels);

  /** Joins this process's container to the network; does nothing outside a container. */
  void attachSelf(String network);

  boolean hasImage(String image);

  /** Throws {@link ImageUnavailableException} when the image cannot be pulled. */
  void pullImage(String image, IntConsumer percent);

  /** Returns the container id; throws {@link PortInUseException} when a host port is taken. */
  String createAndStart(ContainerRequest request);

  void stop(String containerId, Duration timeout);

  void remove(String containerId);
}
