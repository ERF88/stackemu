package io.github.erf88.stackemu.services.wiremock;

import io.github.erf88.stackemu.core.module.Endpoint;
import java.time.Duration;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.utility.DockerImageName;

/** A WireMock container for integration tests; start one per test class and stop it after. */
public final class TestWireMock {
  public static final String IMAGE =
      "wiremock/wiremock:3.13.3-alpine@sha256:4bba8a13dcdbd2e822f204fc3920527655db766e43758f91e5a65a2dbe5fbea2";

  private TestWireMock() {}

  /** A container on the module's image and command, not yet started. */
  public static GenericContainer<?> container() {
    return new GenericContainer<>(DockerImageName.parse(IMAGE))
        .withCommand(
            "--root-dir=/home/wiremock", "--max-request-journal-entries=1000", "--disable-banner")
        .withExposedPorts(8080)
        .waitingFor(
            Wait.forHttp("/__admin/health")
                .forPort(8080)
                .forStatusCode(200)
                .withStartupTimeout(Duration.ofSeconds(60)));
  }

  public static GenericContainer<?> start() {
    var container = container();
    container.start();
    return container;
  }

  /** The HTTP port (and the admin API on it) as reached from the test. */
  public static Endpoint http(GenericContainer<?> container) {
    return new Endpoint(container.getHost(), container.getMappedPort(8080));
  }
}
