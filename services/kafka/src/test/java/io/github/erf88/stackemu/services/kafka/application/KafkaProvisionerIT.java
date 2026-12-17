package io.github.erf88.stackemu.services.kafka.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.erf88.stackemu.core.module.Endpoint;
import io.github.erf88.stackemu.core.module.ProvisionReport;
import io.github.erf88.stackemu.core.module.ServiceConnection;
import io.github.erf88.stackemu.services.kafka.TestKafka;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import org.apache.kafka.clients.admin.NewTopic;
import org.apache.kafka.common.config.ConfigResource;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.testcontainers.kafka.KafkaContainer;

@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class KafkaProvisionerIT {
  private static final ObjectMapper JSON = new ObjectMapper();

  private static KafkaContainer container;
  private static KafkaClients kafka;
  private static ServiceConnection connection;

  @BeforeAll
  static void start() {
    container = TestKafka.start();
    var bootstrap = TestKafka.bootstrap(container);
    kafka = KafkaClients.connect(bootstrap);
    var port = Integer.parseInt(bootstrap.substring(bootstrap.lastIndexOf(':') + 1));
    connection =
        new ServiceConnection(
            "kafka", Map.of("kafka", new Endpoint(container.getHost(), port)), Map.of(), Map.of());
  }

  @AfterAll
  static void stop() {
    kafka.close();
    container.stop();
  }

  @Test
  void createsEveryDeclaredTopic() throws Exception {
    var report =
        provision(
            """
            { "topics": [
                { "name": "orders.created", "partitions": 3, "config": { "retention.ms": "3600000" } },
                { "name": "audit" }],
              "image": "ignored" }
            """);

    assertThat(report.failed()).isEmpty();
    assertThat(report.created()).containsExactlyInAnyOrder("orders.created", "audit");
    var described =
        Futures.get(
            kafka.admin().describeTopics(List.of("orders.created", "audit")).allTopicNames());
    assertThat(described.get("orders.created").partitions()).hasSize(3);
    assertThat(described.get("audit").partitions()).hasSize(1);
    var config =
        Futures.get(
            kafka
                .admin()
                .describeConfigs(
                    List.of(new ConfigResource(ConfigResource.Type.TOPIC, "orders.created")))
                .all());
    assertThat(config.values().iterator().next().get("retention.ms").value()).isEqualTo("3600000");
  }

  @Test
  void secondRunReportsExistingAndChangesNothing() throws Exception {
    var settings =
        """
        { "topics": [{ "name": "stable", "partitions": 2 }] }
        """;
    provision(settings);

    var report = provision(settings);

    assertThat(report.created()).isEmpty();
    assertThat(report.existing()).containsExactly("stable");
    assertThat(report.failed()).isEmpty();
    assertThat(partitions("stable")).isEqualTo(2);
  }

  @Test
  void aPartitionMismatchIsReportedNotApplied() throws Exception {
    Futures.get(kafka.admin().createTopics(List.of(new NewTopic("payments", 6, (short) 1))).all());

    var report = provision("{ \"topics\": [{ \"name\": \"payments\", \"partitions\": 2 }] }");

    assertThat(report.created()).isEmpty();
    assertThat(report.existing()).containsExactly("payments");
    assertThat(report.failed())
        .containsExactly(
            "payments: has 6 partitions, stackemu.yaml declares 2; Kafka cannot reduce partitions,"
                + " delete the topic to recreate it");
    assertThat(partitions("payments")).isEqualTo(6);
  }

  @Test
  void oneBadTopicFailsAlone() throws Exception {
    var report =
        provision(
            """
            { "topics": [
                { "name": "ok" },
                { "name": "bad", "config": { "retention.ms": "soon" } }] }
            """);

    assertThat(report.created()).containsExactly("ok");
    assertThat(report.failed()).hasSize(1).allMatch(f -> f.startsWith("bad: "));
  }

  @Test
  void aTopicDeclaredTwiceIsCreatedOnceAndReported() throws Exception {
    var report =
        provision(
            """
            { "topics": [
                { "name": "twice", "partitions": 2 },
                { "name": "twice", "partitions": 3 }] }
            """);

    assertThat(report.created()).containsExactly("twice");
    assertThat(report.failed())
        .containsExactly("twice: declared more than once in stackemu.yaml; the first one is used");
    assertThat(partitions("twice")).isEqualTo(2);
  }

  private static ProvisionReport provision(String json) throws Exception {
    JsonNode settings = JSON.readTree(json);
    return new KafkaProvisioner().provision(connection, settings, Path.of("."));
  }

  private static int partitions(String topic) {
    return Futures.get(kafka.admin().describeTopics(List.of(topic)).allTopicNames())
        .get(topic)
        .partitions()
        .size();
  }
}
