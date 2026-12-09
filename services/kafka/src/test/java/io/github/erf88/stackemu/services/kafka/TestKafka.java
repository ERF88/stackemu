package io.github.erf88.stackemu.services.kafka;

import org.testcontainers.kafka.KafkaContainer;
import org.testcontainers.utility.DockerImageName;

/** A Kafka container for integration tests; start one per test class and stop it after. */
public final class TestKafka {
  private static final String IMAGE =
      "apache/kafka:4.2.1@sha256:9916d60eca5d599550e2c320230808fda342124ba550bb4ac4ea8591803262a0";

  private TestKafka() {}

  public static KafkaContainer start() {
    var container =
        new KafkaContainer(DockerImageName.parse(IMAGE).asCompatibleSubstituteFor("apache/kafka"));
    container.start();
    return container;
  }

  public static String bootstrap(KafkaContainer container) {
    return container.getBootstrapServers();
  }
}
