package io.github.erf88.stackemu.services.rabbitmq.application;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.erf88.stackemu.core.module.Endpoint;
import io.github.erf88.stackemu.services.rabbitmq.TestRabbit;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.utility.DockerImageName;

@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class RabbitModuleIT {
  @Test
  void dataSurvivesANewContainerOnTheSameVolume() {
    var volume = "stackemu-rabbit-it-" + UUID.randomUUID();
    var docker = org.testcontainers.DockerClientFactory.instance().client();
    try {
      var first = broker(volume);
      try {
        first.start();
        try (var api = api(first)) {
          api.put(
              "queues/%2F/survivor",
              Map.of("durable", true, "arguments", Map.of("x-queue-type", "classic")));
          var published =
              api.post(
                  "exchanges/%2F/amq.default/publish",
                  Map.of(
                      "properties", Map.of("delivery_mode", 2),
                      "routing_key", "survivor",
                      "payload", "kept",
                      "payload_encoding", "string"));
          assertThat(published.path("routed").asBoolean()).isTrue();
        }
        // SIGTERM, so the broker flushes to disk the way `docker stop` does
        docker.stopContainerCmd(first.getContainerId()).withTimeout(30).exec();
      } finally {
        first.close();
      }

      try (var second = broker(volume)) {
        second.start();
        try (var api = api(second)) {
          // the statistics refresh every 5 s, so ask for the messages themselves
          var peeked =
              api.post(
                  "queues/%2F/survivor/get",
                  Map.of("count", 10, "ackmode", "ack_requeue_true", "encoding", "auto"));
          assertThat(peeked).hasSize(1);
          assertThat(peeked.get(0).path("payload").asText()).isEqualTo("kept");
        }
      }
    } finally {
      docker.removeVolumeCmd(volume).exec();
    }
  }

  private static GenericContainer<?> broker(String volume) {
    return new GenericContainer<>(DockerImageName.parse(TestRabbit.IMAGE))
        .withEnv("RABBITMQ_NODENAME", "rabbit@localhost")
        .withCreateContainerCmdModifier(
            cmd -> {
              var host = cmd.getHostConfig();
              cmd.withHostConfig(
                  host.withBinds(
                      new com.github.dockerjava.api.model.Bind(
                          volume,
                          new com.github.dockerjava.api.model.Volume("/var/lib/rabbitmq"))));
            })
        .withExposedPorts(15672)
        .waitingFor(
            Wait.forHttp("/api/overview")
                .forPort(15672)
                .forStatusCode(401)
                .withStartupTimeout(Duration.ofSeconds(90)));
  }

  private static ManagementClient api(GenericContainer<?> container) {
    return ManagementClient.connect(
        new Endpoint(container.getHost(), container.getMappedPort(15672)),
        RabbitModule.USER,
        RabbitModule.PASSWORD);
  }
}
