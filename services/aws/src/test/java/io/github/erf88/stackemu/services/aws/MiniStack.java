package io.github.erf88.stackemu.services.aws;

import java.net.URI;
import java.time.Duration;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;

/** A MiniStack container for integration tests; start one per test class and stop it after. */
public final class MiniStack {
  private static final String IMAGE =
      "ministackorg/ministack:1.5.25@sha256:1754efa38cac6fbaa696d9ce0fe30cd28f74e67e4ba60167a8a96bd167dfd9b1";

  private MiniStack() {}

  public static GenericContainer<?> start() {
    var container =
        new GenericContainer<>(IMAGE)
            .withExposedPorts(4566)
            .withEnv("SERVICES", "s3,sqs,sns,dynamodb")
            .waitingFor(
                Wait.forHttp("/_ministack/health")
                    .forPort(4566)
                    .withStartupTimeout(Duration.ofSeconds(60)));
    container.start();
    return container;
  }

  public static URI endpoint(GenericContainer<?> container) {
    return URI.create("http://" + container.getHost() + ":" + container.getMappedPort(4566));
  }
}
