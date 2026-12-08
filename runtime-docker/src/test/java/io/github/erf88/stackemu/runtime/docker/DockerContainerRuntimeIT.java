package io.github.erf88.stackemu.runtime.docker;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.github.erf88.stackemu.core.orchestration.ContainerRequest;
import io.github.erf88.stackemu.core.orchestration.Labels;
import io.github.erf88.stackemu.core.orchestration.PortBinding;
import io.github.erf88.stackemu.core.runtime.ImageUnavailableException;
import io.github.erf88.stackemu.core.runtime.PortInUseException;
import io.github.erf88.stackemu.core.runtime.RuntimeUnavailableException;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class DockerContainerRuntimeIT {
  private static final String IMAGE = "traefik/whoami:v1.10";
  private final DockerContainerRuntime runtime = DockerContainerRuntime.fromEnvironment();
  private final String project = "stackemu-it-" + UUID.randomUUID().toString().substring(0, 8);

  private ContainerRequest request(String service, int hostPort) {
    return new ContainerRequest(
        "stackemu-" + project + "-" + service,
        IMAGE,
        "stackemu-" + project,
        service,
        Map.of(),
        List.of(),
        List.of(new PortBinding("http", 80, "127.0.0.1", hostPort)),
        Optional.empty(),
        Map.of(Labels.PROJECT, project, Labels.SERVICE, service, Labels.SPEC_HASH, "abc"));
  }

  @AfterEach
  void cleanUp() {
    for (var container : runtime.listManaged(project)) runtime.remove(container.id());
    runtime.removeNetwork("stackemu-" + project);
  }

  @Test
  void createsLabeledContainerOnItsNetwork() {
    runtime.verifyAvailable();
    if (!runtime.hasImage(IMAGE)) runtime.pullImage(IMAGE, percent -> {});
    runtime.ensureNetwork("stackemu-" + project, Map.of(Labels.PROJECT, project));

    var id = runtime.createAndStart(request("web", 28080));

    assertThat(runtime.listManaged(project))
        .singleElement()
        .satisfies(
            c -> {
              assertThat(c.id()).isEqualTo(id);
              assertThat(c.serviceId()).isEqualTo("web");
              assertThat(c.specHash()).isEqualTo("abc");
              assertThat(c.running()).isTrue();
            });
  }

  @Test
  void listsOnlyManagedContainersOfTheProject() {
    assertThat(runtime.listManaged(project)).isEmpty();
  }

  @Test
  void secondBindOfTheSamePortIsPortInUse() {
    if (!runtime.hasImage(IMAGE)) runtime.pullImage(IMAGE, percent -> {});
    runtime.ensureNetwork("stackemu-" + project, Map.of(Labels.PROJECT, project));
    runtime.createAndStart(request("one", 28081));

    assertThatThrownBy(() -> runtime.createAndStart(request("two", 28081)))
        .isInstanceOfSatisfying(
            PortInUseException.class, e -> assertThat(e.port()).isEqualTo(28081));
  }

  @Test
  void unknownImageIsImageUnavailable() {
    assertThatThrownBy(() -> runtime.pullImage("stackemu/does-not-exist:0", percent -> {}))
        .isInstanceOf(ImageUnavailableException.class)
        .hasMessageContaining("stackemu/does-not-exist:0");
  }

  @Test
  void unreachableDaemonIsRuntimeUnavailable() {
    var unreachable = DockerContainerRuntime.forHost("tcp://127.0.0.1:1");

    assertThatThrownBy(unreachable::verifyAvailable)
        .isInstanceOf(RuntimeUnavailableException.class)
        .hasMessageContaining("/var/run/docker.sock");
  }

  @Test
  void stopsAndRemovesQuietly() {
    if (!runtime.hasImage(IMAGE)) runtime.pullImage(IMAGE, percent -> {});
    runtime.ensureNetwork("stackemu-" + project, Map.of(Labels.PROJECT, project));
    var id = runtime.createAndStart(request("web", 28082));

    runtime.stop(id, Duration.ofSeconds(1));
    runtime.stop(id, Duration.ofSeconds(1));

    assertThat(runtime.listManaged(project))
        .singleElement()
        .satisfies(c -> assertThat(c.running()).isFalse());
  }
}
