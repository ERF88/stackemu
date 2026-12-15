package io.github.erf88.stackemu.services.rabbitmq;

import io.github.erf88.stackemu.core.module.Endpoint;
import java.time.Duration;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.containers.wait.strategy.WaitStrategy;
import org.testcontainers.rabbitmq.RabbitMQContainer;
import org.testcontainers.utility.DockerImageName;

/** A RabbitMQ container for integration tests; start one per test class and stop it after. */
public final class TestRabbit {
  public static final String IMAGE =
      "rabbitmq:4.4.2-management-alpine@sha256:2e46d2e409a5583d74a53bb8907544279d1a1330edc6352461c15100b903d3e8";

  private TestRabbit() {}

  public static RabbitMQContainer start() {
    var container =
        new RabbitMQContainer(DockerImageName.parse(IMAGE).asCompatibleSubstituteFor("rabbitmq"))
            .waitingFor(managementIsUp());
    container.start();
    return container;
  }

  /** Ready when the management API answers (401 without credentials), which is after AMQP. */
  public static WaitStrategy managementIsUp() {
    return Wait.forHttp("/api/overview")
        .forPort(15672)
        .forStatusCode(401)
        .withStartupTimeout(Duration.ofSeconds(90));
  }

  /** The management API as reached from the test, on its mapped HTTP port. */
  public static Endpoint management(RabbitMQContainer container) {
    return new Endpoint(container.getHost(), container.getHttpPort());
  }
}
